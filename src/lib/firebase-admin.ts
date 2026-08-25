import * as admin from 'firebase-admin';

if (!admin.apps.length) {
  try {
    const serviceAccountJson = process.env.FIREBASE_SERVICE_ACCOUNT_KEY;
    if (serviceAccountJson) {
      const serviceAccount = JSON.parse(serviceAccountJson);
      admin.initializeApp({
        credential: admin.credential.cert(serviceAccount),
        storageBucket: process.env.FIREBASE_STORAGE_BUCKET || `${serviceAccount.project_id}.appspot.com`
      });
    } else {
      console.warn("FIREBASE_SERVICE_ACCOUNT_KEY not found. Firebase Admin is not initialized properly.");
      // Fallback for local testing or implicit auth on GCP
      admin.initializeApp({
        storageBucket: process.env.FIREBASE_STORAGE_BUCKET
      });
    }
  } catch (error) {
    console.error('Firebase admin initialization error', error);
  }
}

export const adminStorage = admin.storage();
export const bucket = adminStorage.bucket();
