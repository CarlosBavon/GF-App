require('dotenv').config();
const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
const nodemailer = require('nodemailer');
const mongoose = require('mongoose');

// Initialize Express
const app = express();

// Middleware
app.use(cors());
app.use(bodyParser.json());

// Track MongoDB connection status
let isMongoConnected = false;

// MongoDB Connection with better error handling
const connectMongoDB = async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected to MongoDB');
    isMongoConnected = true;
  } catch (err) {
    console.error('❌ MongoDB connection error:', err.message);
    console.log('🔄 Server will continue without MongoDB. Data will not be saved to database.');
    isMongoConnected = false;
  }
};

// Initialize MongoDB connection
connectMongoDB();

// Application Schema
const applicationSchema = new mongoose.Schema({
  name: String,
  instagram: String,
  age: Number,
  zodiac: String,
  cuddleRating: Number,
  punTolerance: Number,
  sharesFood: Boolean,
  idealDate: String,
  submittedAt: { type: Date, default: Date.now }
});

const Application = mongoose.model('Application', applicationSchema);

// Email Transporter
const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS,
  }
});

// Format data for email
const formatApplication = (data) => {
  const fields = [
    { name: 'Name', value: data.name },
    { name: 'Instagram', value: data.instagram },
    { name: 'Age', value: data.age },
    { name: 'Zodiac', value: data.zodiac || 'Not specified' },
    { name: 'Cuddle Rating', value: '★'.repeat(data.cuddleRating) + ` (${data.cuddleRating}/5)` },
    { name: 'Pun Tolerance', value: '★'.repeat(data.punTolerance) + ` (${data.punTolerance}/5)` },
    { name: 'Shares Food', value: data.sharesFood ? '✅ Yes' : '❌ No' },
    { name: 'Ideal Date', value: data.idealDate }
  ];

  return fields.map(field => 
    `<tr>
      <td style="padding: 8px; border-bottom: 1px solid #eee;"><strong>${field.name}</strong></td>
      <td style="padding: 8px; border-bottom: 1px solid #eee;">${field.value}</td>
    </tr>`
  ).join('');
};

// Health check endpoint
app.get('/api/health', (req, res) => {
  res.json({ 
    status: 'ok', 
    mongodb: isMongoConnected ? 'connected' : 'disconnected',
    timestamp: new Date().toISOString()
  });
});

// Application endpoint
app.post('/api/apply', async (req, res) => {
  try {
    const formData = req.body;
    let savedApplication = null;

    // Save to MongoDB if connected
    if (isMongoConnected) {
      try {
        const newApplication = new Application(formData);
        savedApplication = await newApplication.save();
        console.log('✅ Application saved to database');
      } catch (dbError) {
        console.error('❌ Error saving to database:', dbError.message);
        // Continue with email even if database save fails
      }
    } else {
      console.log('⚠️ MongoDB not connected, skipping database save');
    }

    // Send email
    try {
      await transporter.sendMail({
        from: `"Girlfriend App" <${process.env.EMAIL_USER}>`,
        to: process.env.YOUR_EMAIL,
        subject: '❤️ New Girlfriend Application!',
        html: `
          <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
            <h1 style="color: #e91e63;">New Application from ${formData.name}</h1>
            <table style="width: 100%; border-collapse: collapse; margin: 20px 0;">
              ${formatApplication(formData)}
            </table>
            <p style="color: #888; font-size: 14px;">
              Submitted at: ${new Date().toLocaleString()}<br>
              ${savedApplication ? `Database ID: ${savedApplication._id}` : 'Not saved to database'}
            </p>
          </div>
        `
      });
      console.log('✅ Email sent successfully');
    } catch (emailError) {
      console.error('❌ Error sending email:', emailError.message);
      throw emailError; // Re-throw to be caught by outer catch
    }

    res.json({ 
      success: true, 
      id: savedApplication ? savedApplication._id : null,
      message: 'Application submitted successfully!'
    });
  } catch (error) {
    console.error('❌ Error processing application:', error);
    res.status(500).json({ 
      success: false, 
      error: 'Failed to process application. Please try again.',
      details: error.message 
    });
  }
});

// Get all applications (for admin view)
app.get('/api/applications', async (req, res) => {
  try {
    if (!isMongoConnected) {
      return res.status(503).json({ 
        error: 'Database not available',
        message: 'MongoDB is not connected. Cannot retrieve applications.' 
      });
    }

    const applications = await Application.find().sort({ submittedAt: -1 });
    res.json(applications);
  } catch (error) {
    console.error('❌ Error fetching applications:', error);
    res.status(500).json({ 
      error: 'Failed to fetch applications',
      details: error.message 
    });
  }
});

// Start server
const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`🚀 Server running on port ${PORT}`);
  console.log(`📊 Health check available at: http://localhost:${PORT}/api/health`);
});