# The engine alone. It needs only a C++17 compiler and no library.
# The same file builds it natively and, through emcmake, for WebAssembly.

cmake_minimum_required(VERSION 3.16)
project(WebStochastic CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_CXX_EXTENSIONS OFF)
if(NOT CMAKE_BUILD_TYPE)
  set(CMAKE_BUILD_TYPE Release)
endif()

set(SRC ${CMAKE_CURRENT_SOURCE_DIR}/engine/src)
add_library(webstochastic STATIC ${SRC}/chain.cpp ${SRC}/model.cpp ${SRC}/sheet.cpp ${SRC}/line.cpp ${SRC}/plane.cpp ${SRC}/space.cpp)
target_include_directories(webstochastic PUBLIC ${SRC})
target_compile_options(webstochastic PUBLIC -Wall -Wextra $<$<CONFIG:Release>:-O3> -fno-math-errno)

if(EMSCRIPTEN)
  target_compile_options(webstochastic PUBLIC -fwasm-exceptions -msimd128)
  target_link_options(webstochastic PUBLIC -fwasm-exceptions -sALLOW_MEMORY_GROWTH=1 -sSTACK_SIZE=1MB)
endif()

enable_testing()
add_executable(engine_tests engine/tests/test_engine.cpp)
target_link_libraries(engine_tests webstochastic)
add_test(NAME engine COMMAND engine_tests)

if(EMSCRIPTEN)
  target_link_options(engine_tests PRIVATE -sEXIT_RUNTIME=1)
  # The module for the web page: webstochastic.mjs and webstochastic.wasm
  add_executable(webstochastic_module engine/bindings/bindings.cpp)
  set_target_properties(webstochastic_module PROPERTIES OUTPUT_NAME webstochastic SUFFIX .mjs)
  target_link_libraries(webstochastic_module webstochastic embind)
  target_link_options(webstochastic_module PRIVATE
    -sMODULARIZE=1 -sEXPORT_ES6=1 -sEXPORT_NAME=createWebStochastic -sENVIRONMENT=web,worker,node -sFILESYSTEM=0)
endif()
