set(WEBVIEW_SOURCES
    ${CMAKE_CURRENT_LIST_DIR}/webview/EventLoop.cpp
    ${CMAKE_CURRENT_LIST_DIR}/webview/Widget.cpp
    ${CMAKE_CURRENT_LIST_DIR}/webview/WebView.cpp
    ${CMAKE_CURRENT_LIST_DIR}/webview/WebviewWidget.cpp
    ${CMAKE_CURRENT_LIST_DIR}/webview/WebviewWindow.cpp
    ${CMAKE_CURRENT_LIST_DIR}/webview/Dialog.cpp
    ${CMAKE_CURRENT_LIST_DIR}/webview/TrayIcon.cpp
    ${CMAKE_CURRENT_LIST_DIR}/common/Utils.cpp
)

set(WEBVIEW_INCLUDE_DIRS
    ${CMAKE_CURRENT_LIST_DIR}
)

set(WEBVIEW_LIB_DIR ${CMAKE_CURRENT_LIST_DIR})

set(WEBVIEW_LIBRARIES

    Boost::regex
    Boost::json

    # webview2
    advapi32 ole32 oleaut32 shell32 shlwapi user32
    version uuid dwmapi comdlg32
)

set(WEBVIEW_COMPILE_DEFINITIONS
    -DCMAKE_SOURCE_DIR="${CMAKE_CURRENT_SOURCE_DIR}"
    -DWIN32_LEAN_AND_MEAN
)

macro(add_webview_to_target
    target_name
    resource_path
)
    target_sources(${target_name} PRIVATE ${WEBVIEW_SOURCES})
    target_include_directories(${target_name} PRIVATE ${WEBVIEW_INCLUDE_DIRS})
    target_link_libraries(${target_name} PRIVATE ${WEBVIEW_LIBRARIES})
    target_compile_definitions(${target_name} PRIVATE ${WEBVIEW_COMPILE_DEFINITIONS})
    target_compile_options(${target_name} PRIVATE
        $<$<CONFIG:Debug>:-Og>
    )

    if(CMAKE_BUILD_TYPE STREQUAL "Debug")
        target_compile_definitions(${target_name} PRIVATE
            -DRESOURCE_PATH="${resource_path}"
        )
    endif()
endmacro()