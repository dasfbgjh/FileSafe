cmake_minimum_required(VERSION 3.10)
project(FileSafe
    VERSION 1.0.4
    DESCRIPTION "a file crypto tool"
    LANGUAGES CXX
    HOMEPAGE_URL "https://github.com/dasfbgjh/FileSafe"
)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

if(NOT CMAKE_CROSSCOMPILING)
    set(CMAKE_RUNTIME_OUTPUT_DIRECTORY ${CMAKE_CURRENT_SOURCE_DIR}/bin)
endif()

include(${CMAKE_CURRENT_SOURCE_DIR}/appInfo/AppInfo.cmake)

# 核心静态库
add_subdirectory(core)

# 可执行入口（命令行启动）
if(NOT ANDROID)
    add_subdirectory(cli)
endif()

# Windows 版本可执行入口（GUI 界面）
if(WIN32)
    add_subdirectory(windows)
endif()
