import mongoose from 'mongoose';
import User from '../models/user.model.js';
import Session from '../models/session.model.js';
import Alert from '../models/alert.model.js';
import Incident from '../models/incident.model.js';
import IncidentEvent from '../models/incident-event.model.js';
import Deployment from '../models/deployment.model.js';

const connectionStates = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
};

export default async function connectToDatabase(uri, { requiredDatabase } = {}) {
  await mongoose.connect(uri, requiredDatabase ? { autoCreate: false, autoIndex: false } : {});
  if (requiredDatabase && mongoose.connection.name !== requiredDatabase) {
    await mongoose.disconnect();
    throw new Error(`Assessment demo requires the dedicated MongoDB database "${requiredDatabase}".`);
  }
  await Promise.all([
    User.createIndexes(),
    Session.createIndexes(),
    Alert.createIndexes(),
    Incident.createIndexes(),
    IncidentEvent.createIndexes(),
    Deployment.createIndexes(),
  ]);
  return mongoose.connection;
}

export function getDatabaseHealth() {
  const state = mongoose.connection.readyState;

  return {
    connected: state === 1,
    state: connectionStates[state] ?? 'unknown',
  };
}
