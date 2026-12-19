#[derive(Debug, thiserror::Error)]
pub enum ScheduleError {
    #[error("invalid schedule: {0}")]
    Invalid(&'static str),
    #[error("unknown time zone")]
    UnknownTimeZone,
    #[error("time computation failed")]
    Time(#[from] jiff::Error),
    #[error(transparent)]
    Kernel(#[from] vj_kernel::KernelError),
}

pub type ScheduleResult<T> = Result<T, ScheduleError>;
