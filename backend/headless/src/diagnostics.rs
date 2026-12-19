const DEFAULT_FILTER: &str = "info";

pub fn install() {
    vj_engine::install_logging(DEFAULT_FILTER);
}
