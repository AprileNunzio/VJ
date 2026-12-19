const DEFAULT_FILTER: &str = "info,vj=debug,vj_kernel=debug";

pub fn install() {
    vj_engine::install_logging(DEFAULT_FILTER);
}
