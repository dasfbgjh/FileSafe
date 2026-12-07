cmake_minimum_required(VERSION 3.10)
project(FileSafeWin)

if(WIN32)
    find_package(Boost REQUIRED CONFIG COMPONENTS
        asio
        filesystem
        regex
        json
        beast
    )

    set(RESOURCE_NAME_PREFIX ${PROJECT_NAME})
    set(RESOURCE_PATH ${CMAKE_CURRENT_SOURCE_DIR}/static)
    add_subdirectory(${CMAKE_CURRENT_SOURCE_DIR}/../resource ${CMAKE_CURRENT_BINARY_DIR}/resource)

    if(NOT CMAKE_CROSSCOMPILING AND CMAKE_BUILD_TYPE STREQUAL "Debug")
        add_definitions(-DRESOURCE_PATH="${RESOURCE_PATH}")
    endif()

    if(NOT CMAKE_BUILD_TYPE STREQUAL "Debug")
        set(WIN_GUI WIN32)
    endif()

    include(${CMAKE_CURRENT_SOURCE_DIR}/lib/webview.cmake)

    add_executable(FileSafeWin
        ${WIN_GUI}
        ${APPINFO_SRC}
        main.cpp
    )
    target_link_libraries(FileSafeWin PRIVATE
        FileSafeCore
        ${RESOURCE_NAME_PREFIX}_resource
    )
    target_include_directories(FileSafeWin PRIVATE
        ${RESOURCE_INCLUDE_DIR}
    )
    target_compile_definitions(FileSafeWin PRIVATE
        -DWIN32_LEAN_AND_MEAN
    )
    target_link_options(FileSafeWin PRIVATE
        -static-libstdc++ -static-libgcc -static
    )
    add_webview_to_target(FileSafeWin ${RESOURCE_PATH})
endif()