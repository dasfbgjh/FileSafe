#ifndef FILESAFE_SERVICE_H
#define FILESAFE_SERVICE_H

#include <filesystem>
#include <memory>
#include <string>
#include <functional>

namespace filesafe {

struct ServiceConfig {
    std::filesystem::path dataDir;
    std::filesystem::path outputDir;
    std::string host = "127.0.0.1";
    unsigned short port = 8080;
};

class Service {
public:
    Service();
    ~Service();

    Service( const Service & ) = delete;
    Service &operator=( const Service & ) = delete;
    Service( Service && ) = delete;
    Service &operator=( Service && ) = delete;

    bool start( const ServiceConfig &config );

    void stop();

    bool running() const;

    unsigned short port() const;

    void wait();

private:
    class Impl;
    std::unique_ptr<Impl> m_impl;
};

} // namespace filesafe

#endif // FILESAFE_SERVICE_H