#include "FileSafeService.h"

#include "App.h"
#include "Logger.hpp"
#include "Utils.h"

#include <exception>
#include <memory>

namespace filesafe {

class Service::Impl {
public:
    std::unique_ptr<App> app;
};

Service::Service()
    : m_impl( new Impl() ) {
}

Service::~Service() {
    stop();
}

bool Service::start( const ServiceConfig &config ) {
    if ( m_impl->app ) {
        return true;
    }

    try {
        std::unique_ptr<App> app( new App( config.dataDir, config.outputDir ) );
        if ( !app->start( config.port, config.host ) ) {
            return false;
        }
        m_impl->app = std::move( app );
    } catch ( const std::exception &e ) {
        LOG_ERROR << "服务启动异常: " + std::string( e.what() );
        return false;
    }
    return true;
}

void Service::stop() {
    if ( !m_impl->app ) {
        return;
    }

    m_impl->app->stop();
    m_impl->app.reset();
}

bool Service::running() const {
    return m_impl->app && m_impl->app->running();
}

unsigned short Service::port() const {
    return m_impl->app ? m_impl->app->port() : 0;
}

void Service::wait() {
    if ( m_impl->app ) {
        m_impl->app->wait();
    }
}

} // namespace filesafe