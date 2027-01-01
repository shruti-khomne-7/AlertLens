import mongoose from 'mongoose';

export const demoDatabase = 'alertlens_assessment';
export const demoCredentials = {
  email: 'judge@alertlens.example',
  password: 'AlertLens-Judge-Demo-2027!',
};

export function isAssessmentDemoEnabled() {
  return process.env.ASSESSMENT_DEMO === 'true' && mongoose.connection.name === demoDatabase;
}
