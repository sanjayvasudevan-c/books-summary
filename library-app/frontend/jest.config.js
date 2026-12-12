module.exports = {
  preset: 'jest-expo',
  setupFilesAfterEnv: ['<rootDir>/jest.setup.ts'],
  testPathIgnorePatterns: ['/node_modules/', '\\.emulator\\.test\\.ts$', '/tests/rules/', '/__fixtures__/', '/__golden__/']
};
