//! Authoritative startup transition state.
//!
//! `Launcher` owns Host discovery, version checks, profile preparation and the
//! owned Host process. This module owns only the presentation hand-off after
//! those existing steps succeed: a Rust state machine that accepts idempotent
//! reports from the overlay/main windows, enforces bounded timings and records
//! the authoritative phase for the overlay snapshot.
//!
//! The overlay never decides readiness. It polls `get_startup_snapshot` and
//! reports visual milestones back; a stale session, wrong window label or
//! malformed condition is rejected without advancing state.

use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Arc, Mutex, Weak};
use std::thread;
use std::time::{Duration, Instant};

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager, WebviewWindow};

use crate::launcher::Launcher;

pub const OVERLAY_WINDOW: &str = "splash-overlay";
pub const MAIN_WINDOW: &str = "main";
/// The official web client mounts its application at the origin root.
pub const HOME_ROUTE: &str = "/";

const TICK_INTERVAL: Duration = Duration::from_millis(50);
const FALLBACK_FADE_GUARD: Duration = Duration::from_millis(320);

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "PascalCase")]
pub enum StartupPhase {
    Preflight,
    FootprintCollapse,
    BlackHoleBreathing,
    SingularityConverge,
    BurstReveal,
    CrtPostProcess,
    Interactive,
    Fallback,
}

impl StartupPhase {
    pub fn is_terminal(self) -> bool {
        matches!(self, StartupPhase::Interactive | StartupPhase::Fallback)
    }

    /// The overlay only owns the screen after the L1–L3 checks pass. During
    /// Preflight the main window shows the local three-check shell instead, so
    /// the animation never covers the checks the user is waiting on.
    pub fn presents_overlay(self) -> bool {
        matches!(
            self,
            StartupPhase::FootprintCollapse
                | StartupPhase::BlackHoleBreathing
                | StartupPhase::SingularityConverge
                | StartupPhase::BurstReveal
                | StartupPhase::CrtPostProcess
        )
    }
}

#[derive(Clone, Debug, Serialize, PartialEq, Eq)]
pub struct StartupSnapshot {
    pub session_id: u64,
    pub phase: StartupPhase,
    pub home_ready: bool,
    pub main_presented: bool,
    pub reveal_complete: bool,
    pub min_dwell_remaining_ms: u64,
    pub deadline_ms: u64,
    /// Extension: remote desktop, battery saver or a test-harness override.
    /// The frontend also honours `prefers-reduced-motion`.
    pub reduced_motion: bool,
}

#[derive(Clone, Debug, Serialize, PartialEq, Eq)]
pub struct StartupTraceEntry {
    pub name: String,
    pub at_ms: u64,
    pub session_id: u64,
    pub phase: StartupPhase,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
pub struct StartupPhaseMetrics {
    pub session_id: u64,
    pub phase: String,
    pub frames: u64,
    pub duration_ms: f64,
    pub avg_ms: f64,
    pub p50_ms: f64,
    pub p95_ms: f64,
    pub p99_ms: f64,
    pub max_ms: f64,
    pub over_50ms: u64,
    pub long_tasks: u64,
}

#[derive(Clone, Debug)]
pub struct StartupConfig {
    pub home_timeout_ms: u64,
    pub min_dwell_ms: u64,
    pub collapse_timeout_ms: u64,
    pub singularity_timeout_ms: u64,
    pub main_presented_timeout_ms: u64,
    pub reveal_timeout_ms: u64,
    pub crt_arm_timeout_ms: u64,
    pub crt_total_timeout_ms: u64,
}

impl Default for StartupConfig {
    fn default() -> Self {
        Self {
            home_timeout_ms: 20_000,
            min_dwell_ms: 400,
            collapse_timeout_ms: 2_000,
            singularity_timeout_ms: 1_500,
            main_presented_timeout_ms: 500,
            reveal_timeout_ms: 1_200,
            crt_arm_timeout_ms: 1_000,
            crt_total_timeout_ms: 1_800,
        }
    }
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub enum StartupEffect {
    ShowMainAndFocus,
    FocusMain,
    HideOverlay,
    Fallback { reason: String },
}

#[derive(Clone, Debug)]
pub struct HomeSignals {
    pub route: String,
    pub mounted: bool,
    pub hydration_complete: bool,
    pub critical_assets_ready: bool,
}

#[derive(Clone, Debug)]
struct Session {
    id: u64,
    phase: StartupPhase,
    phase_started_ms: u64,
    home_ready: bool,
    main_presented: bool,
    reveal_complete: bool,
    crt_armed: bool,
    main_presented_at_ms: Option<u64>,
    crt_armed_at_ms: Option<u64>,
    breathing_started_ms: Option<u64>,
    deadline_ms: Option<u64>,
    launcher_generation: Option<u64>,
    reduced_motion: bool,
    fallback_reason: Option<String>,
    trace: Vec<StartupTraceEntry>,
    metrics: Vec<StartupPhaseMetrics>,
}

impl Session {
    fn trace(&mut self, name: &str, now_ms: u64) {
        self.trace.push(StartupTraceEntry {
            name: name.to_string(),
            at_ms: now_ms,
            session_id: self.id,
            phase: self.phase,
        });
    }

    fn enter_fallback(&mut self, now_ms: u64, reason: &str) -> Vec<StartupEffect> {
        if self.phase.is_terminal() {
            return Vec::new();
        }
        self.phase = StartupPhase::Fallback;
        self.phase_started_ms = now_ms;
        self.fallback_reason = Some(reason.to_string());
        self.trace("fallback", now_ms);
        vec![StartupEffect::Fallback {
            reason: reason.to_string(),
        }]
    }
}

/// Pure, clock-injected state machine. All methods take monotonic milliseconds
/// from the caller; unit tests never sleep or start a window/Host.
pub struct StartupMachine {
    config: StartupConfig,
    next_session_id: u64,
    session: Option<Session>,
}

impl StartupMachine {
    pub fn new(config: StartupConfig) -> Self {
        Self {
            config,
            next_session_id: 0,
            session: None,
        }
    }

    pub fn begin(&mut self, now_ms: u64, reduced_motion: bool) -> u64 {
        self.next_session_id = self.next_session_id.wrapping_add(1);
        let id = self.next_session_id;
        let mut session = Session {
            id,
            phase: StartupPhase::Preflight,
            phase_started_ms: now_ms,
            home_ready: false,
            main_presented: false,
            reveal_complete: false,
            crt_armed: false,
            main_presented_at_ms: None,
            crt_armed_at_ms: None,
            breathing_started_ms: None,
            deadline_ms: None,
            launcher_generation: None,
            reduced_motion,
            fallback_reason: None,
            trace: Vec::new(),
            metrics: Vec::new(),
        };
        session.trace("session_started", now_ms);
        self.session = Some(session);
        id
    }

    pub fn session_id(&self) -> Option<u64> {
        self.session.as_ref().map(|session| session.id)
    }

    pub fn phase(&self) -> Option<StartupPhase> {
        self.session.as_ref().map(|session| session.phase)
    }

    fn session_mut(&mut self, session_id: u64) -> Result<&mut Session, String> {
        let session = self
            .session
            .as_mut()
            .ok_or_else(|| "启动会话尚未开始".to_string())?;
        if session.id != session_id {
            return Err("启动会话已过期".into());
        }
        Ok(session)
    }

    pub fn preflight_passed(
        &mut self,
        now_ms: u64,
        launcher_generation: u64,
    ) -> Result<Vec<StartupEffect>, String> {
        let deadline_ms = self.config.home_timeout_ms;
        let session = self.session.as_mut().ok_or("启动会话尚未开始")?;
        if session.phase == StartupPhase::Preflight {
            session.launcher_generation = Some(launcher_generation);
            session.phase = StartupPhase::FootprintCollapse;
            session.phase_started_ms = now_ms;
            session.deadline_ms = Some(now_ms.saturating_add(deadline_ms));
            session.trace("preflight_passed", now_ms);
            session.trace("collapse_start", now_ms);
            return Ok(Vec::new());
        }
        if session.launcher_generation == Some(launcher_generation)
            && !session.phase.is_terminal()
        {
            return Ok(Vec::new());
        }
        Err("当前启动阶段不能再次通过前置检查".into())
    }

    /// Leave the animated startup for the existing local recovery surface.
    /// Early Launcher branches (existing Host, upgrade offer, failure) use this
    /// instead of the timed fallback hook.
    pub fn interrupt(&mut self, now_ms: u64, reason: &str) -> Vec<StartupEffect> {
        let Some(session) = self.session.as_mut() else {
            return Vec::new();
        };
        if session.phase.is_terminal() {
            return Vec::new();
        }
        session.phase = StartupPhase::Fallback;
        session.phase_started_ms = now_ms;
        session.fallback_reason = Some(reason.to_string());
        session.trace("startup_interrupted", now_ms);
        vec![StartupEffect::HideOverlay]
    }

    pub fn home_ready(
        &mut self,
        session_id: u64,
        now_ms: u64,
        signals: &HomeSignals,
    ) -> Result<Vec<StartupEffect>, String> {
        if !signals.mounted || !signals.hydration_complete || !signals.critical_assets_ready {
            return Err("首页就绪必须同时满足路由、挂载、水合与关键资源".into());
        }
        if normalized_route(&signals.route) != HOME_ROUTE {
            return Err("首页路由尚未命中".into());
        }
        {
            let session = self.session_mut(session_id)?;
            if session.phase.is_terminal() {
                if session.home_ready {
                    return Ok(Vec::new());
                }
                return Err("启动已经结束".into());
            }
            if session.phase == StartupPhase::Preflight {
                return Err("前置检查尚未通过".into());
            }
            if session.home_ready {
                return Ok(Vec::new());
            }
            session.home_ready = true;
            session.trace("home_ready_adjudicated", now_ms);
        }
        Ok(self.tick(now_ms))
    }

    pub fn phase_complete(
        &mut self,
        session_id: u64,
        phase: StartupPhase,
        now_ms: u64,
    ) -> Result<Vec<StartupEffect>, String> {
        let mut effects = Vec::new();
        {
            let session = self.session_mut(session_id)?;
            if session.phase.is_terminal() {
                return Ok(Vec::new());
            }
            if session.phase == phase
                && matches!(
                    phase,
                    StartupPhase::FootprintCollapse | StartupPhase::SingularityConverge
                )
            {
                match phase {
                    StartupPhase::FootprintCollapse => {
                        session.phase = StartupPhase::BlackHoleBreathing;
                        session.phase_started_ms = now_ms;
                        session.breathing_started_ms = Some(now_ms);
                        session.trace("breathing_start", now_ms);
                    }
                    StartupPhase::SingularityConverge => {
                        if !session.home_ready {
                            return Ok(session.enter_fallback(now_ms, "singularity_without_home"));
                        }
                        session.phase = StartupPhase::BurstReveal;
                        session.phase_started_ms = now_ms;
                        session.trace("burst_start", now_ms);
                        effects.push(StartupEffect::ShowMainAndFocus);
                    }
                    _ => {}
                }
            } else if phase == StartupPhase::FootprintCollapse
                && session.phase == StartupPhase::BlackHoleBreathing
            {
                return Ok(Vec::new());
            } else if phase == StartupPhase::SingularityConverge
                && matches!(
                    session.phase,
                    StartupPhase::BurstReveal
                        | StartupPhase::CrtPostProcess
                        | StartupPhase::Interactive
                )
            {
                return Ok(Vec::new());
            } else {
                return Ok(session.enter_fallback(now_ms, "phase_complete_out_of_order"));
            }
        }
        effects.extend(self.tick(now_ms));
        Ok(effects)
    }

    pub fn main_presented(
        &mut self,
        session_id: u64,
        now_ms: u64,
        _first_frame_ts: f64,
    ) -> Result<Vec<StartupEffect>, String> {
        let session = self.session_mut(session_id)?;
        if session.main_presented {
            return Ok(Vec::new());
        }
        if session.phase != StartupPhase::BurstReveal {
            return Ok(session.enter_fallback(now_ms, "main_presented_out_of_order"));
        }
        session.main_presented = true;
        session.main_presented_at_ms = Some(now_ms);
        session.trace("main_presented", now_ms);
        Ok(Vec::new())
    }

    pub fn reveal_complete(
        &mut self,
        session_id: u64,
        now_ms: u64,
    ) -> Result<Vec<StartupEffect>, String> {
        let session = self.session_mut(session_id)?;
        if session.reveal_complete
            && matches!(
                session.phase,
                StartupPhase::CrtPostProcess | StartupPhase::Interactive
            )
        {
            return Ok(Vec::new());
        }
        if session.phase != StartupPhase::BurstReveal || !session.main_presented {
            return Ok(session.enter_fallback(now_ms, "reveal_before_main_presented"));
        }
        session.reveal_complete = true;
        session.phase = StartupPhase::CrtPostProcess;
        session.phase_started_ms = now_ms;
        session.trace("reveal_complete", now_ms);
        Ok(Vec::new())
    }

    pub fn crt_armed(
        &mut self,
        session_id: u64,
        now_ms: u64,
    ) -> Result<Vec<StartupEffect>, String> {
        let session = self.session_mut(session_id)?;
        if session.crt_armed {
            return Ok(Vec::new());
        }
        if session.phase != StartupPhase::CrtPostProcess || !session.reveal_complete {
            return Ok(session.enter_fallback(now_ms, "crt_armed_out_of_order"));
        }
        session.crt_armed = true;
        session.crt_armed_at_ms = Some(now_ms);
        session.trace("crt_start", now_ms);
        Ok(vec![StartupEffect::HideOverlay, StartupEffect::FocusMain])
    }

    pub fn crt_complete(
        &mut self,
        session_id: u64,
        now_ms: u64,
    ) -> Result<Vec<StartupEffect>, String> {
        let session = self.session_mut(session_id)?;
        if session.phase == StartupPhase::Interactive {
            return Ok(Vec::new());
        }
        if session.phase != StartupPhase::CrtPostProcess || !session.crt_armed {
            return Ok(session.enter_fallback(now_ms, "crt_complete_without_arm"));
        }
        session.phase = StartupPhase::Interactive;
        session.phase_started_ms = now_ms;
        session.trace("crt_end", now_ms);
        session.trace("interactive", now_ms);
        Ok(vec![StartupEffect::HideOverlay])
    }

    pub fn tick(&mut self, now_ms: u64) -> Vec<StartupEffect> {
        let config = self.config.clone();
        let Some(session) = self.session.as_mut() else {
            return Vec::new();
        };
        if session.phase == StartupPhase::Preflight || session.phase.is_terminal() {
            return Vec::new();
        }

        // The bounded home wait starts when the existing checks pass and the
        // hidden main WebView starts loading the official page.
        if !session.home_ready {
            if let Some(deadline) = session.deadline_ms {
                if now_ms >= deadline {
                    return session.enter_fallback(now_ms, "home_ready_timeout");
                }
            }
        }

        if session.phase == StartupPhase::BlackHoleBreathing && session.home_ready {
            let dwell = if session.reduced_motion {
                0
            } else {
                config.min_dwell_ms
            };
            if let Some(start) = session.breathing_started_ms {
                if now_ms >= start.saturating_add(dwell) {
                    session.phase = StartupPhase::SingularityConverge;
                    session.phase_started_ms = now_ms;
                    session.trace("singularity_start", now_ms);
                }
            }
        }

        let elapsed = now_ms.saturating_sub(session.phase_started_ms);
        let failure = match session.phase {
            StartupPhase::FootprintCollapse if elapsed > config.collapse_timeout_ms => {
                Some("collapse_timeout")
            }
            StartupPhase::SingularityConverge if elapsed > config.singularity_timeout_ms => {
                Some("singularity_timeout")
            }
            StartupPhase::BurstReveal if !session.main_presented => {
                (elapsed > config.main_presented_timeout_ms).then_some("main_presented_timeout")
            }
            StartupPhase::BurstReveal => {
                let since_presented = session
                    .main_presented_at_ms
                    .map(|at| now_ms.saturating_sub(at))
                    .unwrap_or(elapsed);
                (since_presented > config.reveal_timeout_ms).then_some("reveal_timeout")
            }
            StartupPhase::CrtPostProcess if !session.crt_armed => {
                (elapsed > config.crt_arm_timeout_ms).then_some("crt_arm_timeout")
            }
            StartupPhase::CrtPostProcess => {
                let since_armed = session
                    .crt_armed_at_ms
                    .map(|at| now_ms.saturating_sub(at))
                    .unwrap_or(elapsed);
                (since_armed > config.crt_total_timeout_ms).then_some("crt_timeout")
            }
            _ => None,
        };
        match failure {
            Some(reason) => session.enter_fallback(now_ms, reason),
            None => Vec::new(),
        }
    }

    pub fn snapshot(&self, now_ms: u64) -> StartupSnapshot {
        let Some(session) = self.session.as_ref() else {
            return StartupSnapshot {
                session_id: 0,
                phase: StartupPhase::Interactive,
                home_ready: false,
                main_presented: false,
                reveal_complete: false,
                min_dwell_remaining_ms: 0,
                deadline_ms: 0,
                reduced_motion: false,
            };
        };
        let min_dwell_remaining_ms = if session.home_ready
            && matches!(
                session.phase,
                StartupPhase::FootprintCollapse
                    | StartupPhase::BlackHoleBreathing
                    | StartupPhase::Preflight
            )
        {
            if session.reduced_motion {
                0
            } else if let Some(start) = session.breathing_started_ms {
                self.config
                    .min_dwell_ms
                    .saturating_sub(now_ms.saturating_sub(start))
            } else {
                self.config.min_dwell_ms
            }
        } else {
            0
        };
        let deadline_ms = if !session.home_ready {
            session
                .deadline_ms
                .map(|deadline| deadline.saturating_sub(now_ms))
                .unwrap_or(0)
        } else {
            0
        };
        StartupSnapshot {
            session_id: session.id,
            phase: session.phase,
            home_ready: session.home_ready,
            main_presented: session.main_presented,
            reveal_complete: session.reveal_complete,
            min_dwell_remaining_ms,
            deadline_ms,
            reduced_motion: session.reduced_motion,
        }
    }

    pub fn trace(&self) -> Vec<StartupTraceEntry> {
        self.session
            .as_ref()
            .map(|session| session.trace.clone())
            .unwrap_or_default()
    }

    pub fn trace_event(&mut self, name: &str, at_ms: u64) {
        if let Some(session) = self.session.as_mut() {
            session.trace(name, at_ms);
        }
    }

    pub fn add_metrics(&mut self, metric: StartupPhaseMetrics) -> Result<(), String> {
        let session = self.session_mut(metric.session_id)?;
        if session.phase == StartupPhase::Fallback {
            return Err("启动已降级，不再接收性能指标".into());
        }
        if session.metrics.len() >= 12 {
            return Err("单个启动会话的性能指标数量过多".into());
        }
        if !matches!(
            metric.phase.as_str(),
            "FootprintCollapse"
                | "BlackHoleBreathing"
                | "SingularityConverge"
                | "BurstReveal"
                | "CrtPostProcess"
        ) {
            return Err("未知的启动动画阶段".into());
        }
        if metric.frames == 0
            || metric.frames > 1_000_000
            || !metric.duration_ms.is_finite()
            || !metric.avg_ms.is_finite()
            || !metric.p50_ms.is_finite()
            || !metric.p95_ms.is_finite()
            || !metric.p99_ms.is_finite()
            || !metric.max_ms.is_finite()
            || metric.duration_ms < 0.0
            || metric.avg_ms < 0.0
            || metric.max_ms < 0.0
        {
            return Err("性能指标包含无效数值".into());
        }
        session.metrics.push(metric);
        Ok(())
    }

    pub fn metrics(&self) -> Vec<StartupPhaseMetrics> {
        self.session
            .as_ref()
            .map(|session| session.metrics.clone())
            .unwrap_or_default()
    }
}

fn normalized_route(route: &str) -> &str {
    let lower_query = route
        .split_once('?')
        .map(|(path, _)| path)
        .unwrap_or(route);
    lower_query
        .split_once('#')
        .map(|(path, _)| path)
        .unwrap_or(lower_query)
}

// ---------------------------------------------------------------------------
// Tauri coordinator
// ---------------------------------------------------------------------------

pub struct StartupCoordinator {
    app: AppHandle,
    epoch: Instant,
    machine: Mutex<StartupMachine>,
    overlay_ready: AtomicBool,
    visuals_enabled: AtomicBool,
    overlay_created_ms: AtomicU64,
    overlay_first_paint_ms: AtomicU64,
    launcher: Mutex<Option<Weak<Launcher>>>,
    self_weak: Mutex<Option<Weak<StartupCoordinator>>>,
}

impl StartupCoordinator {
    pub fn new(app: AppHandle, config: StartupConfig) -> Self {
        Self {
            app,
            epoch: Instant::now(),
            machine: Mutex::new(StartupMachine::new(config)),
            overlay_ready: AtomicBool::new(false),
            visuals_enabled: AtomicBool::new(true),
            overlay_created_ms: AtomicU64::new(0),
            overlay_first_paint_ms: AtomicU64::new(0),
            launcher: Mutex::new(None),
            self_weak: Mutex::new(None),
        }
    }

    /// Must be called once with the Arc that will be managed by Tauri. The
    /// timer and fallback guard keep only a Weak reference so app shutdown can
    /// drop the coordinator.
    pub fn remember_self(self: &Arc<Self>) {
        *self.self_weak.lock().unwrap() = Some(Arc::downgrade(self));
    }

    fn now_ms(&self) -> u64 {
        self.epoch.elapsed().as_millis() as u64
    }

    pub fn set_visuals_enabled(&self, enabled: bool) {
        self.visuals_enabled.store(enabled, Ordering::Release);
    }

    pub fn mark_overlay_created(&self) {
        self.overlay_created_ms
            .store(self.now_ms().max(1), Ordering::Release);
    }

    pub fn attach_launcher(&self, launcher: Weak<Launcher>) {
        *self.launcher.lock().unwrap() = Some(launcher);
    }

    pub fn begin_session(self: &Arc<Self>) -> u64 {
        if !self.visuals_enabled.load(Ordering::Acquire) {
            return 0;
        }
        let reduced = detect_reduced_motion();
        let now = self.now_ms();
        let overlay_created = self.overlay_created_ms.load(Ordering::Acquire);
        let overlay_first_paint = self.overlay_first_paint_ms.load(Ordering::Acquire);
        let id = {
            let mut machine = self.machine.lock().unwrap();
            let id = machine.begin(now, reduced);
            if overlay_created > 0 {
                machine.trace_event("overlay_window_created", overlay_created);
            }
            if overlay_first_paint > 0 {
                machine.trace_event("overlay_first_paint", overlay_first_paint);
            }
            id
        };
        crate::log(&format!(
            "startup session {id} preflight started (reduced_motion={reduced})"
        ));
        // Preflight keeps the local three-check shell visible in the main
        // window and leaves the overlay hidden until `preflight_passed`.
        self.show_main_for_preflight();
        self.hide_overlay();
        let weak = Arc::downgrade(self);
        thread::spawn(move || loop {
            thread::sleep(TICK_INTERVAL);
            let Some(coordinator) = weak.upgrade() else {
                break;
            };
            if !coordinator.session_active(id) {
                break;
            }
            coordinator.background_tick();
        });
        id
    }

    fn session_active(&self, id: u64) -> bool {
        let machine = self.machine.lock().unwrap();
        machine.session_id() == Some(id)
            && machine
                .phase()
                .map(|phase| !phase.is_terminal())
                .unwrap_or(false)
    }

    fn background_tick(&self) {
        let now = self.now_ms();
        let (effects, id) = {
            let mut machine = self.machine.lock().unwrap();
            let effects = machine.tick(now);
            (effects, machine.session_id().unwrap_or(0))
        };
        self.apply_effects(effects, id);
    }

    pub fn preflight_passed(&self, launcher_generation: u64) {
        if !self.visuals_enabled.load(Ordering::Acquire) {
            return;
        }
        let now = self.now_ms();
        let (effects, id, start_animation) = {
            let mut machine = self.machine.lock().unwrap();
            let before = machine.phase();
            let effects = machine.preflight_passed(now, launcher_generation).unwrap_or_default();
            let start_animation = before == Some(StartupPhase::Preflight)
                && machine.phase() == Some(StartupPhase::FootprintCollapse);
            (effects, machine.session_id().unwrap_or(0), start_animation)
        };
        crate::log(&format!(
            "startup session {id}: existing preflight checks passed (generation {launcher_generation})"
        ));
        if start_animation {
            // The checks are done: cover the main window with its own bounds
            // and start the collapse from the neutral mask.
            self.show_overlay_covering_main();
        }
        self.apply_effects(effects, id);
    }

    /// Hide the animated surface without turning the Launcher's own state into
    /// an error. Used when existing-Host/upgrade/error branches take over.
    pub fn interrupt_startup(&self, reason: &str) {
        if !self.visuals_enabled.load(Ordering::Acquire) {
            return;
        }
        let now = self.now_ms();
        let (effects, id) = {
            let mut machine = self.machine.lock().unwrap();
            let effects = machine.interrupt(now, reason);
            (effects, machine.session_id().unwrap_or(0))
        };
        self.apply_effects(effects, id);
    }

    fn apply_effects(&self, effects: Vec<StartupEffect>, session_id: u64) {
        for effect in effects {
            match effect {
                StartupEffect::ShowMainAndFocus => self.show_main_and_focus(session_id),
                StartupEffect::FocusMain => self.focus_main(),
                StartupEffect::HideOverlay => self.hide_overlay(),
                StartupEffect::Fallback { reason } => {
                    self.handle_fallback(session_id, &reason);
                }
            }
        }
    }

    fn handle_fallback(&self, session_id: u64, reason: &str) {
        crate::log(&format!(
            "startup session {session_id} entered fallback: {reason}"
        ));
        // Let the overlay's own fade run first, but do not depend on it: this
        // guard removes the always-on-top window even if its WebView is stuck.
        let app = self.app.clone();
        let weak = self
            .self_weak
            .lock()
            .unwrap()
            .clone()
            .unwrap_or_else(|| Weak::new());
        thread::spawn(move || {
            thread::sleep(FALLBACK_FADE_GUARD);
            let Some(coordinator) = weak.upgrade() else {
                return;
            };
            let hide = {
                let machine = coordinator.machine.lock().unwrap();
                machine.session_id() == Some(session_id)
                    && machine.phase() == Some(StartupPhase::Fallback)
            };
            if hide {
                if let Some(window) = app.get_webview_window(OVERLAY_WINDOW) {
                    let _ = window.hide();
                }
            }
        });
        let launcher = self.launcher.lock().unwrap().clone();
        if let Some(launcher) = launcher.and_then(|weak| weak.upgrade()) {
            launcher.startup_fallback(reason);
        } else {
            self.show_main_and_focus(session_id);
        }
    }

    fn show_main_for_preflight(&self) {
        let app = self.app.clone();
        let _ = self.app.run_on_main_thread(move || {
            if let Some(window) = app.get_webview_window(MAIN_WINDOW) {
                let _ = window.unminimize();
                if let Err(error) = window.show() {
                    crate::log(&format!("could not show the local shell for preflight: {error}"));
                }
                let _ = window.set_focus();
            }
        });
    }

    fn show_overlay(&self) {
        let app = self.app.clone();
        let _ = self.app.run_on_main_thread(move || {
            if let Some(window) = app.get_webview_window(OVERLAY_WINDOW) {
                sync_overlay_bounds(&app, &window);
                prepare_overlay_window(&window);
                // Paint the neutral mask synchronously before the window is
                // made visible again (important for a Retry/new session), so
                // no transparent or stale frame precedes it.
                let _ = window.eval(
                    "window.__folioSplashReset && window.__folioSplashReset();",
                );
                if let Err(error) = window.show() {
                    crate::log(&format!("could not show startup overlay: {error}"));
                }
            }
        });
    }

    /// Show the overlay exactly over the main window, then hide the main
    /// window behind it. Used when the checks pass and the animation starts.
    fn show_overlay_covering_main(&self) {
        let app = self.app.clone();
        let _ = self.app.run_on_main_thread(move || {
            if let Some(overlay) = app.get_webview_window(OVERLAY_WINDOW) {
                sync_overlay_bounds(&app, &overlay);
                prepare_overlay_window(&overlay);
                let _ = overlay.eval(
                    "window.__folioSplashReset && window.__folioSplashReset();",
                );
                if let Err(error) = overlay.show() {
                    crate::log(&format!("could not show startup overlay: {error}"));
                }
            }
            if let Some(main) = app.get_webview_window(MAIN_WINDOW) {
                let _ = main.hide();
            }
        });
    }

    fn hide_overlay(&self) {
        if let Some(window) = self.app.get_webview_window(OVERLAY_WINDOW) {
            let _ = window.hide();
        }
    }

    fn show_main_and_focus(&self, session_id: u64) {
        let app = self.app.clone();
        let _ = self.app.run_on_main_thread(move || {
            if let Some(window) = app.get_webview_window(MAIN_WINDOW) {
                let _ = window.unminimize();
                let _ = window.show();
                let _ = window.set_focus();
                // Wake the injected probe immediately after the real show,
                // instead of waiting for its next 80ms snapshot poll. The
                // The probe waits one rAF before reporting the first frame.
                // The session id travels in the eval so confirmation does not
                // need an extra snapshot round trip.
                let _ = window.eval(format!(
                    "window.__folioMainShown && window.__folioMainShown({session_id});"
                ));
            }
        });
    }

    fn focus_main(&self) {
        let app = self.app.clone();
        let _ = self.app.run_on_main_thread(move || {
            if let Some(window) = app.get_webview_window(MAIN_WINDOW) {
                let _ = window.show();
                let _ = window.set_focus();
            }
        });
    }

    pub fn overlay_ready(&self) {
        let now = self.now_ms().max(1);
        self.overlay_first_paint_ms.store(now, Ordering::Release);
        self.overlay_ready.store(true, Ordering::Release);
        if !self.visuals_enabled.load(Ordering::Acquire) {
            return;
        }
        let presents = {
            let mut machine = self.machine.lock().unwrap();
            if machine.session_id().is_some() {
                machine.trace_event("overlay_first_paint", now);
            }
            machine
                .phase()
                .map(|phase| phase.presents_overlay())
                .unwrap_or(false)
        };
        if presents {
            self.show_overlay();
        }
    }

    pub fn overlay_cleared(&self, session_id: u64) -> Result<(), String> {
        let hide = {
            let machine = self.machine.lock().unwrap();
            let matches_session = machine.session_id() == Some(session_id);
            let phase = machine.phase();
            let hint = machine.session_id().is_none() || matches_session;
            hint && matches!(
                phase,
                Some(StartupPhase::Fallback)
                    | Some(StartupPhase::Interactive)
                    | Some(StartupPhase::CrtPostProcess)
            )
        };
        if hide {
            self.hide_overlay();
        }
        Ok(())
    }

    fn with_effects(&self, session_id: u64, result: Result<Vec<StartupEffect>, String>) -> Result<(), String> {
        match result {
            Ok(effects) => {
                self.apply_effects(effects, session_id);
                Ok(())
            }
            Err(error) => {
                crate::log(&format!(
                    "startup report rejected for session {session_id}: {error}"
                ));
                Err(error)
            }
        }
    }

    pub fn report_home_ready(
        &self,
        session_id: u64,
        route: String,
        mounted: bool,
        hydration_complete: bool,
        critical_assets_ready: bool,
    ) -> Result<(), String> {
        let now = self.now_ms();
        let result = {
            let mut machine = self.machine.lock().unwrap();
            let signals = HomeSignals {
                route,
                mounted,
                hydration_complete,
                critical_assets_ready,
            };
            let result = machine.home_ready(session_id, now, &signals);
            if result.is_ok() {
                machine.trace_push("home_ready_reported", now, session_id);
            }
            result
        };
        self.with_effects(session_id, result)
    }

    pub fn report_phase_complete(
        &self,
        session_id: u64,
        phase: StartupPhase,
    ) -> Result<(), String> {
        let now = self.now_ms();
        let result = {
            let mut machine = self.machine.lock().unwrap();
            machine.phase_complete(session_id, phase, now)
        };
        self.with_effects(session_id, result)
    }

    pub fn report_main_presented(
        &self,
        session_id: u64,
        first_frame_ts: f64,
    ) -> Result<(), String> {
        let now = self.now_ms();
        let result = {
            let mut machine = self.machine.lock().unwrap();
            machine.main_presented(session_id, now, first_frame_ts)
        };
        let outcome = self.with_effects(session_id, result);
        if outcome.is_ok() {
            self.wake_overlay();
        }
        outcome
    }

    fn wake_overlay(&self) {
        if let Some(window) = self.app.get_webview_window(OVERLAY_WINDOW) {
            let _ = window.eval(
                "window.__folioOverlayRefresh && window.__folioOverlayRefresh();",
            );
        }
    }

    pub fn report_reveal_complete(&self, session_id: u64) -> Result<(), String> {
        let now = self.now_ms();
        let result = {
            let mut machine = self.machine.lock().unwrap();
            machine.reveal_complete(session_id, now)
        };
        self.with_effects(session_id, result)
    }

    pub fn report_crt_armed(&self, session_id: u64) -> Result<(), String> {
        let now = self.now_ms();
        let result = {
            let mut machine = self.machine.lock().unwrap();
            machine.crt_armed(session_id, now)
        };
        self.with_effects(session_id, result)
    }

    pub fn report_crt_complete(&self, session_id: u64) -> Result<(), String> {
        let now = self.now_ms();
        let result = {
            let mut machine = self.machine.lock().unwrap();
            machine.crt_complete(session_id, now)
        };
        self.with_effects(session_id, result)
    }

    pub fn snapshot(&self) -> StartupSnapshot {
        let now = self.now_ms();
        let (effects, id, snapshot) = {
            let mut machine = self.machine.lock().unwrap();
            let effects = machine.tick(now);
            let id = machine.session_id().unwrap_or(0);
            let snapshot = machine.snapshot(now);
            (effects, id, snapshot)
        };
        self.apply_effects(effects, id);
        snapshot
    }

    pub fn trace(&self) -> Vec<StartupTraceEntry> {
        let now = self.now_ms();
        let (effects, id, trace) = {
            let mut machine = self.machine.lock().unwrap();
            let effects = machine.tick(now);
            let id = machine.session_id().unwrap_or(0);
            let trace = machine.trace();
            (effects, id, trace)
        };
        self.apply_effects(effects, id);
        trace
    }

    pub fn report_metrics(&self, metric: StartupPhaseMetrics) -> Result<(), String> {
        let mut machine = self.machine.lock().unwrap();
        machine.add_metrics(metric.clone())?;
        drop(machine);
        if let Ok(json) = serde_json::to_string(&metric) {
            crate::log(&format!("startup metric {json}"));
        }
        Ok(())
    }

    pub fn metrics(&self) -> Vec<StartupPhaseMetrics> {
        self.machine.lock().unwrap().metrics()
    }
}

/// Isolated desktop fixture for smoke-testing the real Tauri windows, probe
/// and overlay without starting any official DSH Host. Only compiled with the
/// optional `folio-test-harness` Cargo feature; production builds ignore every
/// `FOLIO_TEST_*` variable at compile time.
#[cfg(feature = "folio-test-harness")]
pub fn start_test_fixture_if_requested(
    app: &AppHandle,
    startup: &Arc<StartupCoordinator>,
) -> bool {
    let Ok(mode) = std::env::var("FOLIO_TEST_STARTUP_FIXTURE") else {
        return false;
    };
    let mode = if mode.is_empty() {
        "happy".to_string()
    } else {
        mode
    };
    let listener = match std::net::TcpListener::bind("127.0.0.1:0") {
        Ok(listener) => listener,
        Err(error) => {
            crate::log(&format!("test fixture server could not bind: {error}"));
            return false;
        }
    };
    let port = listener
        .local_addr()
        .map(|address| address.port())
        .unwrap_or(0);
    let html = test_fixture_html(&mode);
    thread::spawn(move || {
        use std::io::{Read, Write};
        for stream in listener.incoming() {
            let Ok(mut stream) = stream else { continue };
            let _ = stream.set_read_timeout(Some(Duration::from_secs(2)));
            let mut buffer = [0u8; 2048];
            let read = stream.read(&mut buffer).unwrap_or(0);
            let request = String::from_utf8_lossy(&buffer[..read]);
            let path = request
                .lines()
                .next()
                .and_then(|line| line.split_whitespace().nth(1))
                .unwrap_or("/");
            let is_home = path == "/" || path.starts_with("/?");
            if path.starts_with("/__folio_probe_log") {
                eprintln!("FOLIO_PROBE_DEBUG {path}");
                let response =
                    "HTTP/1.1 204 No Content\r\nContent-Length: 0\r\nConnection: close\r\n\r\n";
                let _ = stream.write_all(response.as_bytes());
                let _ = stream.flush();
                continue;
            }
            eprintln!("FOLIO_FIXTURE_REQUEST {path}");
            let (status, body) = if is_home {
                ("200 OK", html.as_str())
            } else {
                ("404 Not Found", "")
            };
            let response = format!(
                "HTTP/1.1 {status}\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nCache-Control: no-store\r\nConnection: close\r\n\r\n{body}",
                body.len()
            );
            let _ = stream.write_all(response.as_bytes());
            let _ = stream.flush();
        }
    });

    startup.begin_session();
    let app = app.clone();
    let startup = startup.clone();
    thread::spawn(move || {
        // Keep the preflight checks visible for a moment, matching the real
        // startup where Host discovery/version/bootstrap take far longer than
        // one frame; the overlay is only shown once they pass.
        thread::sleep(Duration::from_millis(800));
        startup.preflight_passed(1);
        if let Some(window) = app.get_webview_window(MAIN_WINDOW) {
            if let Ok(url) = url::Url::parse(&format!("http://127.0.0.1:{port}/")) {
                if let Err(error) = window.navigate(url) {
                    crate::log(&format!("test fixture navigation failed: {error}"));
                }
            }
        }
        let deadline = Instant::now() + Duration::from_secs(26);
        loop {
            thread::sleep(Duration::from_millis(60));
            if startup.snapshot().phase.is_terminal() {
                break;
            }
            if Instant::now() >= deadline {
                break;
            }
        }
        let phase = startup.snapshot().phase;
        let trace = startup.trace();
        let metrics = startup.metrics();
        let payload = serde_json::json!({
            "mode": mode,
            "phase": phase,
            "trace": trace,
            "metrics": metrics,
        });
        eprintln!("FOLIO_STARTUP_FIXTURE_RESULT {payload}");
        thread::sleep(Duration::from_millis(2500));
        app.exit(0);
    });
    true
}

#[cfg(feature = "folio-test-harness")]
fn test_fixture_html(mode: &str) -> String {
    const BOOT: &str = r#"<div data-dsh-boot=""><div data-dsh-boot-spinner=""></div><div>Loading plugins…</div></div>"#;
    const HOME: &str = r#"<main><button type="button">New chat</button><a href="/">Home</a><textarea aria-label="Message"></textarea><div>Fixture home</div></main>"#;
    if mode == "never-ready" {
        return format!(
            "<!doctype html><html><head><meta charset=\"utf-8\"><title>Folio startup fixture</title></head><body><div id=\"root\">{BOOT}</div></body></html>"
        );
    }
    if mode == "no-boot" {
        return format!(
            "<!doctype html><html><head><meta charset=\"utf-8\"><title>Folio startup fixture</title></head><body><div id=\"root\">{HOME}</div></body></html>"
        );
    }
    format!(
        "<!doctype html><html><head><meta charset=\"utf-8\"><title>Folio startup fixture</title></head><body><div id=\"root\">{BOOT}</div><script>setTimeout(function(){{var root=document.getElementById('root');if(root) root.innerHTML={HOME_JSON};}},450);</script></body></html>",
        HOME_JSON = serde_json::to_string(HOME).unwrap_or_else(|_| "\"\"".to_string())
    )
}

impl StartupMachine {
    fn trace_push(&mut self, name: &str, now_ms: u64, session_id: u64) {
        if let Some(session) = self.session.as_mut() {
            if session.id == session_id {
                session.trace(name, now_ms);
            }
        }
    }
}

pub fn prepare_overlay_window(window: &WebviewWindow) {
    let _ = window.set_ignore_cursor_events(true);
    #[cfg(windows)]
    unsafe {
        use windows_sys::Win32::UI::WindowsAndMessaging::{
            GetWindowLongPtrW, SetWindowLongPtrW, GWL_EXSTYLE, WS_EX_NOACTIVATE, WS_EX_TOOLWINDOW,
        };
        if let Ok(hwnd) = window.hwnd() {
            let raw = hwnd.0 as *mut core::ffi::c_void;
            let style = GetWindowLongPtrW(raw, GWL_EXSTYLE);
            let next = style
                | (WS_EX_NOACTIVATE | WS_EX_TOOLWINDOW) as isize;
            if next != style {
                SetWindowLongPtrW(raw, GWL_EXSTYLE, next);
            }
        }
    }
}

/// Keep the overlay exactly on the Folio main window's rectangle (same
/// position and size, not the whole monitor work area) so the animation never
/// looks like a full-screen takeover.
pub fn sync_overlay_bounds(app: &AppHandle, overlay: &WebviewWindow) {
    let Some(main) = app.get_webview_window(MAIN_WINDOW) else {
        return;
    };
    let (Ok(position), Ok(size)) = (main.outer_position(), main.outer_size()) else {
        return;
    };
    let _ = overlay.set_position(position);
    let _ = overlay.set_size(size);
}

/// Injected into the main WebView on every document. It is inert in the local
/// shell and only observes the official loopback document.
pub fn probe_initialization_script() -> String {
    format!(
        "window.__FOLIO_PROBE_DEBUG__ = {};\n{}",
        cfg!(feature = "folio-test-harness"),
        include_str!("startup/probe.js")
    )
}

impl StartupCoordinator {
    /// True while the animated startup owns the screen and the main window
    /// must not be revealed by tray/second-instance shortcuts.
    pub fn main_should_stay_hidden(&self) -> bool {
        if !self.visuals_enabled.load(Ordering::Acquire) {
            return false;
        }
        let machine = self.machine.lock().unwrap();
        machine
            .phase()
            .map(|phase| phase.presents_overlay())
            .unwrap_or(false)
    }
}

#[cfg(windows)]
fn detect_reduced_motion() -> bool {
    #[cfg(feature = "folio-test-harness")]
    if std::env::var_os("FOLIO_TEST_REDUCED_MOTION").is_some() {
        return true;
    }
    unsafe {
        use windows_sys::Win32::System::Power::{
            GetSystemPowerStatus, SYSTEM_POWER_STATUS,
        };
        use windows_sys::Win32::UI::WindowsAndMessaging::{GetSystemMetrics, SM_REMOTESESSION};
        if GetSystemMetrics(SM_REMOTESESSION) != 0 {
            return true;
        }
        let mut status: SYSTEM_POWER_STATUS = std::mem::zeroed();
        if GetSystemPowerStatus(&mut status) != 0 && status.SystemStatusFlag == 1 {
            return true;
        }
    }
    false
}

#[cfg(not(windows))]
fn detect_reduced_motion() -> bool {
    #[cfg(feature = "folio-test-harness")]
    if std::env::var_os("FOLIO_TEST_REDUCED_MOTION").is_some() {
        return true;
    }
    false
}

// ---------------------------------------------------------------------------
// Tests: pure machine, no Tauri, no Host, no real data roots.
// ---------------------------------------------------------------------------

#[cfg(test)]
mod tests {
    use super::*;

    fn config() -> StartupConfig {
        StartupConfig::default()
    }

    fn ready_machine(reduced: bool) -> (StartupMachine, u64) {
        let mut machine = StartupMachine::new(config());
        let id = machine.begin(0, reduced);
        machine.preflight_passed(0, 7).unwrap();
        let now = 100;
        machine
            .phase_complete(id, StartupPhase::FootprintCollapse, now)
            .unwrap();
        (machine, id)
    }

    fn good_signals() -> HomeSignals {
        HomeSignals {
            route: "/".into(),
            mounted: true,
            hydration_complete: true,
            critical_assets_ready: true,
        }
    }

    #[test]
    fn phases_only_advance_from_valid_reports() {
        let mut machine = StartupMachine::new(config());
        let id = machine.begin(0, false);
        assert_eq!(machine.phase(), Some(StartupPhase::Preflight));
        assert_eq!(machine.preflight_passed(10, 1).unwrap(), vec![]);
        assert_eq!(machine.phase(), Some(StartupPhase::FootprintCollapse));
        machine
            .phase_complete(id, StartupPhase::FootprintCollapse, 20)
            .unwrap();
        assert_eq!(machine.phase(), Some(StartupPhase::BlackHoleBreathing));
        assert_eq!(machine.home_ready(id, 30, &good_signals()).unwrap(), vec![]);
        // 400ms minimum dwell still counts down; 429 does not advance, 430 does.
        assert!(machine.phase() == Some(StartupPhase::BlackHoleBreathing));
        machine.tick(20 + 399);
        assert_eq!(machine.phase(), Some(StartupPhase::BlackHoleBreathing));
        machine.tick(20 + 400);
        assert_eq!(machine.phase(), Some(StartupPhase::SingularityConverge));
        let effects = machine
            .phase_complete(id, StartupPhase::SingularityConverge, 600)
            .unwrap();
        assert!(effects.contains(&StartupEffect::ShowMainAndFocus));
        assert_eq!(machine.phase(), Some(StartupPhase::BurstReveal));
        machine.main_presented(id, 650, 1.0).unwrap();
        machine.reveal_complete(id, 700).unwrap();
        assert_eq!(machine.phase(), Some(StartupPhase::CrtPostProcess));
        assert_eq!(
            machine.crt_armed(id, 710).unwrap(),
            vec![StartupEffect::HideOverlay, StartupEffect::FocusMain]
        );
        machine.crt_complete(id, 1800).unwrap();
        assert_eq!(machine.phase(), Some(StartupPhase::Interactive));
        assert_eq!(machine.snapshot(1800).phase, StartupPhase::Interactive);
    }

    #[test]
    fn overlay_is_only_presented_after_preflight_passes() {
        // Preflight belongs to the local three-check shell in the main window;
        // the overlay must not hide it while the checks are still running.
        assert!(!StartupPhase::Preflight.presents_overlay());
        for phase in [
            StartupPhase::FootprintCollapse,
            StartupPhase::BlackHoleBreathing,
            StartupPhase::SingularityConverge,
            StartupPhase::BurstReveal,
            StartupPhase::CrtPostProcess,
        ] {
            assert!(phase.presents_overlay(), "{phase:?} should present the overlay");
        }
        assert!(!StartupPhase::Interactive.presents_overlay());
        assert!(!StartupPhase::Fallback.presents_overlay());
    }

    #[test]
    fn reports_are_idempotent() {
        let (mut machine, id) = ready_machine(false);
        assert_eq!(machine.home_ready(id, 110, &good_signals()).unwrap(), vec![]);
        let first = machine.home_ready(id, 120, &good_signals()).unwrap();
        assert_eq!(first, vec![]);
        // Repeating an already-applied visual report must not regress or error.
        assert_eq!(
            machine
                .phase_complete(id, StartupPhase::FootprintCollapse, 130)
                .unwrap(),
            vec![]
        );
        assert_eq!(machine.phase(), Some(StartupPhase::BlackHoleBreathing));
    }

    #[test]
    fn stale_session_and_wrong_route_are_rejected_without_state_change() {
        let (mut machine, id) = ready_machine(false);
        assert!(machine.home_ready(id + 1, 110, &good_signals()).is_err());
        let mut bad = good_signals();
        bad.route = "/session/123".into();
        assert!(machine.home_ready(id, 110, &bad).is_err());
        let mut incomplete = good_signals();
        incomplete.hydration_complete = false;
        assert!(machine.home_ready(id, 110, &incomplete).is_err());
        assert!(!machine.snapshot(110).home_ready);
        assert_eq!(machine.phase(), Some(StartupPhase::BlackHoleBreathing));
    }

    #[test]
    fn home_timeout_is_20s_and_falls_back() {
        let (mut machine, _id) = ready_machine(false);
        assert!(machine.tick(19_999).is_empty());
        assert_eq!(machine.phase(), Some(StartupPhase::BlackHoleBreathing));
        let effects = machine.tick(20_000);
        assert!(effects.iter().any(|effect| matches!(
            effect,
            StartupEffect::Fallback { reason } if reason == "home_ready_timeout"
        )));
        assert_eq!(machine.phase(), Some(StartupPhase::Fallback));
    }

    #[test]
    fn reveal_before_main_presented_falls_back() {
        let (mut machine, id) = ready_machine(false);
        machine.home_ready(id, 110, &good_signals()).unwrap();
        machine.tick(520);
        assert_eq!(machine.phase(), Some(StartupPhase::SingularityConverge));
        machine
            .phase_complete(id, StartupPhase::SingularityConverge, 530)
            .unwrap();
        let effects = machine.reveal_complete(id, 540).unwrap();
        assert!(matches!(effects.first(), Some(StartupEffect::Fallback { .. })));
        assert_eq!(machine.phase(), Some(StartupPhase::Fallback));
    }

    #[test]
    fn main_presented_timeout_falls_back_at_500ms() {
        let (mut machine, id) = ready_machine(false);
        machine.home_ready(id, 110, &good_signals()).unwrap();
        machine.tick(520);
        machine
            .phase_complete(id, StartupPhase::SingularityConverge, 530)
            .unwrap();
        assert!(machine.tick(1_030).is_empty());
        assert!(!machine.tick(1_031).is_empty());
        assert_eq!(machine.phase(), Some(StartupPhase::Fallback));
    }

    #[test]
    fn reduced_motion_skips_dwell_but_keeps_authority_order() {
        let (mut machine, id) = ready_machine(true);
        machine.home_ready(id, 110, &good_signals()).unwrap();
        // Reduced mode advances as soon as breathing is entered.
        assert_eq!(machine.phase(), Some(StartupPhase::SingularityConverge));
        let effects = machine
            .phase_complete(id, StartupPhase::SingularityConverge, 120)
            .unwrap();
        assert!(effects.contains(&StartupEffect::ShowMainAndFocus));
    }

    #[test]
    fn crt_and_visual_timeouts_are_bounded() {
        let (mut machine, id) = ready_machine(false);
        machine.home_ready(id, 110, &good_signals()).unwrap();
        machine.tick(520);
        machine
            .phase_complete(id, StartupPhase::SingularityConverge, 530)
            .unwrap();
        machine.main_presented(id, 560, 1.0).unwrap();
        machine.reveal_complete(id, 600).unwrap();
        assert!(machine.tick(1_599).is_empty());
        assert!(!machine.tick(1_601).is_empty());
        assert_eq!(machine.phase(), Some(StartupPhase::Fallback));
    }

    #[test]
    fn late_old_session_cannot_affect_new_session() {
        let mut machine = StartupMachine::new(config());
        let old = machine.begin(0, false);
        machine.preflight_passed(10, 1).unwrap();
        let new = machine.begin(5_000, false);
        assert_ne!(old, new);
        assert!(machine.home_ready(old, 5_100, &good_signals()).is_err());
        assert_eq!(machine.phase(), Some(StartupPhase::Preflight));
        assert_eq!(machine.snapshot(5_100).session_id, new);
    }

    #[test]
    fn trace_records_adjudication_and_transitions() {
        let (mut machine, id) = ready_machine(false);
        machine.home_ready(id, 110, &good_signals()).unwrap();
        let names: Vec<_> = machine.trace().into_iter().map(|entry| entry.name).collect();
        assert!(names.contains(&"session_started".to_string()));
        assert!(names.contains(&"preflight_passed".to_string()));
        assert!(names.contains(&"breathing_start".to_string()));
        assert!(names.contains(&"home_ready_adjudicated".to_string()));
    }

    fn phase_metric(session_id: u64, phase: &str) -> StartupPhaseMetrics {
        StartupPhaseMetrics {
            session_id,
            phase: phase.to_string(),
            frames: 120,
            duration_ms: 1000.0,
            avg_ms: 8.3,
            p50_ms: 8.0,
            p95_ms: 12.0,
            p99_ms: 14.0,
            max_ms: 16.0,
            over_50ms: 0,
            long_tasks: 0,
        }
    }

    #[test]
    fn metrics_are_scoped_validated_and_reset_per_session() {
        let mut machine = StartupMachine::new(config());
        let first = machine.begin(0, false);
        assert!(machine.add_metrics(phase_metric(first + 1, "FootprintCollapse")).is_err());
        assert!(machine.add_metrics(phase_metric(first, "UnknownPhase")).is_err());
        let mut invalid = phase_metric(first, "BurstReveal");
        invalid.p95_ms = f64::NAN;
        assert!(machine.add_metrics(invalid).is_err());
        machine
            .add_metrics(phase_metric(first, "FootprintCollapse"))
            .unwrap();
        machine.add_metrics(phase_metric(first, "CrtPostProcess")).unwrap();
        assert_eq!(machine.metrics().len(), 2);

        let second = machine.begin(1_000, false);
        assert!(machine.metrics().is_empty());
        assert!(machine.add_metrics(phase_metric(first, "BurstReveal")).is_err());
        machine.add_metrics(phase_metric(second, "BurstReveal")).unwrap();
        let effects = machine.interrupt(2_000, "test_fallback");
        assert_eq!(effects, vec![StartupEffect::HideOverlay]);
        assert!(machine.add_metrics(phase_metric(second, "CrtPostProcess")).is_err());
    }

}
