/**
 * Postinstall patch for react-native-gesture-handler on Windows.
 * Copies shared shadowNodes into android/shadowNodes to keep CMake/Ninja paths under the 260-char MAX_PATH limit.
 */
const fs = require('fs');
const path = require('path');

const srcDir = path.join(__dirname, '../node_modules/react-native-gesture-handler/shared/shadowNodes');
const destDir = path.join(__dirname, '../node_modules/react-native-gesture-handler/android/shadowNodes');
const cmakeFile = path.join(__dirname, '../node_modules/react-native-gesture-handler/android/CMakeLists.txt');

try {
  if (fs.existsSync(srcDir)) {
    fs.cpSync(srcDir, destDir, { recursive: true, force: true });
    if (fs.existsSync(cmakeFile)) {
      let content = fs.readFileSync(cmakeFile, 'utf8');
      content = content.replace('../shared/shadowNodes/*.cpp', './shadowNodes/*.cpp');
      if (!content.includes('PUBLIC ./shadowNodes')) {
        content = content.replace(
          'target_include_directories(react_codegen_rngesturehandler_codegen PUBLIC ../shared/shadowNodes)',
          'target_include_directories(react_codegen_rngesturehandler_codegen PUBLIC ./shadowNodes)\ntarget_include_directories(react_codegen_rngesturehandler_codegen PUBLIC ../shared/shadowNodes)'
        );
      }
      fs.writeFileSync(cmakeFile, content, 'utf8');
      console.log('[patch-gesture-handler] Windows MAX_PATH fix applied successfully.');
    }
  }
} catch (e) {
  console.warn('[patch-gesture-handler] Warning:', e.message);
}

