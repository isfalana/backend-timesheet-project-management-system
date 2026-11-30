process.env.NODE_ENV = 'test';

const path = require('path');
const { execSync } = require('child_process');
const { sequelize } = require('../src/models');

jest.setTimeout(30000);

beforeAll(async () => {
  await sequelize.authenticate();
  await sequelize.query('DROP SCHEMA IF EXISTS public CASCADE; CREATE SCHEMA public;');
  const rootDir = path.resolve(__dirname, '..');
  execSync('npx sequelize-cli db:migrate --env test', {
    cwd: rootDir,
    stdio: 'pipe',
  });
  execSync('npx sequelize-cli db:seed:all --env test', {
    cwd: rootDir,
    stdio: 'pipe',
  });
});

afterAll(async () => {
  await sequelize.close();
});
