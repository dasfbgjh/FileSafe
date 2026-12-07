cmake_minimum_required(VERSION 3.10)
project(resource
    VERSION 1.0.0
    DESCRIPTION "resource to code"
    LANGUAGES CXX
)

if(NOT RESOURCE_NAME_PREFIX)
    message(FATAL_ERROR "RESOURCE_NAME_PREFIX 未设置: 请在上层 CMakeLists.txt 的 add_subdirectory(resource) 之前设置该变量")
endif()
if(NOT RESOURCE_PATH)
    message(FATAL_ERROR "RESOURCE_PATH 未设置: 请在上层 CMakeLists.txt 的 add_subdirectory(resource) 之前设置资源目录")
endif()

set(GENERATE_NAME ${RESOURCE_NAME_PREFIX}_generate)
set(LIBRARY_NAME ${RESOURCE_NAME_PREFIX}_resource)

string(MAKE_C_IDENTIFIER "${RESOURCE_NAME_PREFIX}" RESOURCE_API_IDENT)
set(RESOURCE_API_PREFIX "res_${RESOURCE_API_IDENT}_")

set(RESOURCE_OUTPUT_DIR ${CMAKE_CURRENT_LIST_DIR}/output/${RESOURCE_NAME_PREFIX})
set(RESOURCE_INCLUDE_DIR ${RESOURCE_OUTPUT_DIR}/include)

# 由模板生成带资源库前缀的 resource.h
file(MAKE_DIRECTORY ${RESOURCE_INCLUDE_DIR})
configure_file(
    ${CMAKE_CURRENT_SOURCE_DIR}/include/resource.h.in
    ${RESOURCE_INCLUDE_DIR}/resource.h
    @ONLY
)

file(GLOB_RECURSE RESOURCE_DATA_FILES CONFIGURE_DEPENDS LIST_DIRECTORIES true "${RESOURCE_PATH}/*")

if(NOT CMAKE_CROSSCOMPILING)
    add_executable(${GENERATE_NAME} ${CMAKE_CURRENT_SOURCE_DIR}/src/generate.cpp)
    target_compile_definitions(${GENERATE_NAME} PRIVATE
        -DINPUT_DIR="${RESOURCE_PATH}"
        -DOUTPUT_NAME="${RESOURCE_OUTPUT_DIR}/data.h"
    )

    add_custom_command(
        OUTPUT "${RESOURCE_OUTPUT_DIR}/data.h"
        COMMAND ${CMAKE_RUNTIME_OUTPUT_DIRECTORY}/${GENERATE_NAME}
        DEPENDS ${GENERATE_NAME} ${RESOURCE_DATA_FILES}
        COMMENT "<=== Generating resource header file ===>"
    )

    add_custom_target(${GENERATE_NAME}_run DEPENDS "${RESOURCE_OUTPUT_DIR}/data.h")
endif()

# resource library
add_library(${LIBRARY_NAME} STATIC ${CMAKE_CURRENT_SOURCE_DIR}/src/resource.cpp)
target_include_directories(${LIBRARY_NAME} PRIVATE
    ${RESOURCE_INCLUDE_DIR}
    ${RESOURCE_OUTPUT_DIR}
)

# 向调用方(上层目录)暴露生成头文件目录, 供使用该资源库的目标添加包含路径
set(RESOURCE_INCLUDE_DIR ${RESOURCE_INCLUDE_DIR} PARENT_SCOPE)

if(NOT CMAKE_CROSSCOMPILING)
    add_dependencies(${LIBRARY_NAME} ${GENERATE_NAME}_run)
endif()