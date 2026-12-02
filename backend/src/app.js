const express = require('express');
const path = require('path');
const cors = require('cors');
const helmet = require('helmet');

const authRoutes = require('./routes/authRoutes');
const patientRoutes = require('./routes/patientRoutes');
const documentRoutes = require('./routes/documentRoutes');
const opdRoutes = require('./routes/opdRoutes');
const ehrRoutes = require('./routes/ehrRoutes');

const app = express();

// Security Middleware (allow cross-origin resource loading for uploaded document previews)
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(cors({ origin: process.env.CLIENT_URL || '*' }));

// Body Parser Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Serve Uploaded Historical Documents
app.use('/uploads', express.static(path.resolve(__dirname, '../uploads')));

// Health Check Endpoint
app.get('/api/health', (req, res) => {
  res.status(200).json({
    status: 'UP',
    project: 'SEEHAT Pakistan Healthcare Management Platform',
    version: '1.0.0',
    timestamp: new Date().toISOString(),
  });
});

// Mount Module Routes
app.use('/api/auth', authRoutes);
app.use('/api/patients', patientRoutes);
app.use('/api/documents', documentRoutes);
app.use('/api/opd', opdRoutes);
app.use('/api/ehr', ehrRoutes);

// Catch-all 404 Route
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: `Endpoint '${req.originalUrl}' not found on this server.`,
  });
});

// Central Error Handling Middleware
app.use((err, req, res, next) => {
  console.error('[Global Error]:', err.stack || err.message);
  res.status(err.status || 500).json({
    success: false,
    message: err.message || 'Internal Server Error',
  });
});

module.exports = app;
