const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const env = require('./config/env');
const { apiLimiter } = require('./middleware/rateLimit');
const { notFoundHandler, errorHandler } = require('./middleware/errorHandler');
const apiV1Routes = require('./routes');

const app = express();

if (env.TRUST_PROXY) {
  app.set('trust proxy', 1);
}

app.use(helmet());
app.use(
  cors({
    origin: env.corsOrigins.length === 1 && env.corsOrigins[0] === '*' ? true : env.corsOrigins,
    credentials: true,
  })
);
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));

if (!env.isTest) {
  app.use(morgan('combined'));
}

app.use(env.API_PREFIX, apiLimiter, apiV1Routes);

app.get('/', (_req, res) => {
  res.json({
    success: true,
    message: 'Timesheet Management System API - Rumah Sakit Permata Cirebon',
    api_prefix: env.API_PREFIX,
    health_check: `${env.API_PREFIX}/health`,
  });
});

app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;
