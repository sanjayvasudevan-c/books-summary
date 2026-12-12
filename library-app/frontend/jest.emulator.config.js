const preset = require('jest-expo/jest-preset');

module.exports = {
  preset: 'jest-expo',
  // The RN test environment lacks XMLHttpRequest, which Firestore's web channel needs.
  testEnvironment: 'node',
  testMatch: ['**/*.emulator.test.ts'],
  setupFiles: ['<rootDir>/jest.emulator.env.js'],
  setupFilesAfterEnv: ['<rootDir>/jest.setup.ts', '<rootDir>/jest.emulator.setup.ts'],
  // Firebase ships ESM for the react-native condition; transform it as well.
  transformIgnorePatterns: [
    preset.transformIgnorePatterns[0].replace('standard-navigation)', 'standard-navigation|firebase|@firebase)'),
    ...preset.transformIgnorePatterns.slice(1)
  ],
  transform: { ...preset.transform, '\\.mjs$': preset.transform['\\.[jt]sx?$'] },
  moduleFileExtensions: [...(preset.moduleFileExtensions || ['js', 'json', 'jsx', 'ts', 'tsx']), 'mjs'],
  testTimeout: 30000
};
