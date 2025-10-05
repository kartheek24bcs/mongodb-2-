// ====================================
// STUDENT MANAGEMENT SYSTEM - MVC ARCHITECTURE
// ====================================
// Complete implementation in a single file for easy deployment
// Organized with clear MVC separation

const express = require('express');
const mongoose = require('mongoose');

// ====================================
// CONFIGURATION
// ====================================
const app = express();
const PORT = process.env.PORT || 3000;
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/studentDB';

// Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// ====================================
// MODEL - Student Schema
// ====================================
const studentSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, 'Student name is required'],
    trim: true,
    minlength: [2, 'Name must be at least 2 characters long'],
    maxlength: [100, 'Name cannot exceed 100 characters']
  },
  age: {
    type: Number,
    required: [true, 'Student age is required'],
    min: [5, 'Age must be at least 5 years'],
    max: [100, 'Age cannot exceed 100 years'],
    validate: {
      validator: Number.isInteger,
      message: 'Age must be a whole number'
    }
  },
  course: {
    type: String,
    required: [true, 'Course is required'],
    trim: true,
    enum: {
      values: [
        'Computer Science',
        'Information Technology',
        'Electronics',
        'Mechanical Engineering',
        'Civil Engineering',
        'Business Administration',
        'Medicine',
        'Law',
        'Arts',
        'Commerce',
        'Science',
        'Other'
      ],
      message: '{VALUE} is not a valid course'
    }
  },
  email: {
    type: String,
    trim: true,
    lowercase: true,
    unique: true,
    sparse: true, // Allows multiple null values
    match: [
      /^\w+([\.-]?\w+)*@\w+([\.-]?\w+)*(\.\w{2,3})+$/,
      'Please provide a valid email address'
    ]
  },
  enrollmentDate: {
    type: Date,
    default: Date.now
  },
  status: {
    type: String,
    enum: ['Active', 'Inactive', 'Graduated', 'Suspended'],
    default: 'Active'
  },
  grade: {
    type: String,
    enum: ['A+', 'A', 'B+', 'B', 'C+', 'C', 'D', 'F', 'Not Assigned'],
    default: 'Not Assigned'
  },
  contactNumber: {
    type: String,
    trim: true,
    match: [/^[0-9]{10}$/, 'Please provide a valid 10-digit contact number']
  }
}, {
  timestamps: true // Adds createdAt and updatedAt
});

// Indexes for better query performance
studentSchema.index({ name: 1 });
studentSchema.index({ course: 1 });
studentSchema.index({ status: 1 });

// Instance method - Get student info
studentSchema.methods.getFullInfo = function() {
  return `${this.name} (Age: ${this.age}) - ${this.course} [${this.status}]`;
};

// Static method - Find students by course
studentSchema.statics.findByCourse = function(course) {
  return this.find({ course: course, status: 'Active' });
};

// Virtual property - Calculate age category
studentSchema.virtual('ageCategory').get(function() {
  if (this.age < 13) return 'Child';
  if (this.age < 20) return 'Teenager';
  if (this.age < 30) return 'Young Adult';
  return 'Adult';
});

// Pre-save middleware
studentSchema.pre('save', function(next) {
  console.log(`Saving student: ${this.name}`);
  next();
});

const Student = mongoose.model('Student', studentSchema);

// ====================================
// CONTROLLER - Business Logic
// ====================================
const StudentController = {
  
  // CREATE - Add a new student
  createStudent: async (req, res) => {
    try {
      const { name, age, course, email, contactNumber, status, grade } = req.body;

      // Create new student instance
      const student = new Student({
        name,
        age,
        course,
        email,
        contactNumber,
        status,
        grade
      });

      // Save to database
      const savedStudent = await student.save();

      res.status(201).json({
        success: true,
        message: 'Student created successfully',
        data: savedStudent
      });
    } catch (error) {
      // Handle validation errors
      if (error.name === 'ValidationError') {
        const errors = Object.values(error.errors).map(err => err.message);
        return res.status(400).json({
          success: false,
          message: 'Validation error',
          errors: errors
        });
      }

      // Handle duplicate email error
      if (error.code === 11000) {
        return res.status(400).json({
          success: false,
          message: 'Email already exists'
        });
      }

      res.status(500).json({
        success: false,
        message: 'Error creating student',
        error: error.message
      });
    }
  },

  // READ - Get all students with optional filters
  getAllStudents: async (req, res) => {
    try {
      const { course, status, minAge, maxAge, grade, search } = req.query;
      
      // Build dynamic query
      let query = {};
      
      if (course) query.course = course;
      if (status) query.status = status;
      if (grade) query.grade = grade;
      
      // Age range filter
      if (minAge || maxAge) {
        query.age = {};
        if (minAge) query.age.$gte = parseInt(minAge);
        if (maxAge) query.age.$lte = parseInt(maxAge);
      }
      
      // Search by name
      if (search) {
        query.name = { $regex: search, $options: 'i' };
      }

      const students = await Student.find(query)
        .sort({ createdAt: -1 })
        .select('-__v'); // Exclude version field

      res.status(200).json({
        success: true,
        count: students.length,
        data: students
      });
    } catch (error) {
      res.status(500).json({
        success: false,
        message: 'Error fetching students',
        error: error.message
      });
    }
  },

  // READ - Get a single student by ID
  getStudentById: async (req, res) => {
    try {
      const { id } = req.params;

      const student = await Student.findById(id).select('-__v');

      if (!student) {
        return res.status(404).json({
          success: false,
          message: 'Student not found'
        });
      }

      res.status(200).json({
        success: true,
        data: student
      });
    } catch (error) {
      if (error.kind === 'ObjectId') {
        return res.status(400).json({
          success: false,
          message: 'Invalid student ID format'
        });
      }

      res.status(500).json({
        success: false,
        message: 'Error fetching student',
        error: error.message
      });
    }
  },

  // UPDATE - Update a student by ID
  updateStudent: async (req, res) => {
    try {
      const { id } = req.params;
      const updates = req.body;

      // Find and update with validation
      const student = await Student.findByIdAndUpdate(
        id,
        updates,
        {
          new: true, // Return updated document
          runValidators: true // Run schema validators
        }
      );

      if (!student) {
        return res.status(404).json({
          success: false,
          message: 'Student not found'
        });
      }

      res.status(200).json({
        success: true,
        message: 'Student updated successfully',
        data: student
      });
    } catch (error) {
      if (error.name === 'ValidationError') {
        const errors = Object.values(error.errors).map(err => err.message);
        return res.status(400).json({
          success: false,
          message: 'Validation error',
          errors: errors
        });
      }

      if (error.kind === 'ObjectId') {
        return res.status(400).json({
          success: false,
          message: 'Invalid student ID format'
        });
      }

      if (error.code === 11000) {
        return res.status(400).json({
          success: false,
          message: 'Email already exists'
        });
      }

      res.status(500).json({
        success: false,
        message: 'Error updating student',
        error: error.message
      });
    }
  },

  // DELETE - Delete a student by ID
  deleteStudent: async (req, res) => {
    try {
      const { id } = req.params;

      const student = await Student.findByIdAndDelete(id);

      if (!student) {
        return res.status(404).json({
          success: false,
          message: 'Student not found'
        });
      }

      res.status(200).json({
        success: true,
        message: 'Student deleted successfully',
        data: student
      });
    } catch (error) {
      if (error.kind === 'ObjectId') {
        return res.status(400).json({
          success: false,
          message: 'Invalid student ID format'
        });
      }

      res.status(500).json({
        success: false,
        message: 'Error deleting student',
        error: error.message
      });
    }
  },

  // ADDITIONAL - Get students by course
  getStudentsByCourse: async (req, res) => {
    try {
      const { course } = req.params;

      const students = await Student.findByCourse(course);

      res.status(200).json({
        success: true,
        count: students.length,
        course: course,
        data: students
      });
    } catch (error) {
      res.status(500).json({
        success: false,
        message: 'Error fetching students by course',
        error: error.message
      });
    }
  },

  // ADDITIONAL - Get statistics
  getStatistics: async (req, res) => {
    try {
      const totalStudents = await Student.countDocuments();
      const activeStudents = await Student.countDocuments({ status: 'Active' });
      
      const courseDistribution = await Student.aggregate([
        { $group: { _id: '$course', count: { $sum: 1 } } },
        { $sort: { count: -1 } }
      ]);

      const gradeDistribution = await Student.aggregate([
        { $group: { _id: '$grade', count: { $sum: 1 } } },
        { $sort: { count: -1 } }
      ]);

      const averageAge = await Student.aggregate([
        { $group: { _id: null, avgAge: { $avg: '$age' } } }
      ]);

      res.status(200).json({
        success: true,
        statistics: {
          totalStudents,
          activeStudents,
          inactiveStudents: totalStudents - activeStudents,
          averageAge: averageAge[0]?.avgAge.toFixed(1) || 0,
          courseDistribution,
          gradeDistribution
        }
      });
    } catch (error) {
      res.status(500).json({
        success: false,
        message: 'Error fetching statistics',
        error: error.message
      });
    }
  }
};

// ====================================
// ROUTES - API Endpoints
// ====================================

// Root route - API information
app.get('/', (req, res) => {
  res.json({
    message: 'Student Management System API',
    version: '1.0.0',
    endpoints: {
      'POST /api/students': 'Create a new student',
      'GET /api/students': 'Get all students (with optional filters)',
      'GET /api/students/:id': 'Get student by ID',
      'PUT /api/students/:id': 'Update student by ID',
      'DELETE /api/students/:id': 'Delete student by ID',
      'GET /api/students/course/:course': 'Get students by course',
      'GET /api/students/stats': 'Get system statistics'
    },
    availableCourses: [
      'Computer Science',
      'Information Technology',
      'Electronics',
      'Mechanical Engineering',
      'Civil Engineering',
      'Business Administration',
      'Medicine',
      'Law',
      'Arts',
      'Commerce',
      'Science',
      'Other'
    ]
  });
});

// Student routes
app.post('/api/students', StudentController.createStudent);
app.get('/api/students', StudentController.getAllStudents);
app.get('/api/students/stats', StudentController.getStatistics);
app.get('/api/students/course/:course', StudentController.getStudentsByCourse);
app.get('/api/students/:id', StudentController.getStudentById);
app.put('/api/students/:id', StudentController.updateStudent);
app.delete('/api/students/:id', StudentController.deleteStudent);

// 404 handler
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: 'Route not found'
  });
});

// Error handling middleware
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({
    success: false,
    message: 'Internal server error',
    error: err.message
  });
});

// ====================================
// DATABASE CONNECTION & SERVER START
// ====================================
mongoose.connect(MONGODB_URI, {
  useNewUrlParser: true,
  useUnifiedTopology: true,
})
.then(() => {
  console.log('✅ Connected to MongoDB successfully');
  console.log(`📚 Database: ${MONGODB_URI}`);
  
  // Start server
  app.listen(PORT, () => {
    console.log(`🚀 Server is running on http://localhost:${PORT}`);
    console.log(`📖 API Documentation: http://localhost:${PORT}/`);
  });
})
.catch((error) => {
  console.error('❌ MongoDB connection error:', error);
  process.exit(1);
});

// Graceful shutdown
process.on('SIGINT', async () => {
  console.log('\n🛑 Shutting down gracefully...');
  await mongoose.connection.close();
  console.log('✅ MongoDB connection closed');
  process.exit(0);
});

// ====================================
// EXPORTS (for testing or modular use)
// ====================================
module.exports = { app, Student, StudentController };
