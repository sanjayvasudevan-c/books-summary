const preset = require('jest-expo/jest-preset');

// Plain node environment (no jest-expo preset): the preset stubs global fetch, which
// @firebase/rules-unit-testing needs for emulator discovery.
module.exports = {
  testEnvironment: 'node',
  testMatch: ['<rootDir>/tests/rules/**/*.test.ts'],
  transform: { '\\.[jt]sx?$': preset.transform['\\.[jt]sx?$'] },
  testTimeout: 30000
};
