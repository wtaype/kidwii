// src/core/servicios/firebase.js
// Singleton 100% lazy de Firebase para Kidswii (lee credenciales exclusivamente desde .env)
// CERO imports estáticos -> 0 KB de Firebase bloqueando el primer paint de /

export const firebaseConfig = {
  apiKey: import.meta.env.PUBLIC_FIREBASE_API_KEY || '',
  authDomain: import.meta.env.PUBLIC_FIREBASE_AUTH_DOMAIN || '',
  databaseURL: import.meta.env.PUBLIC_FIREBASE_DATABASE_URL || '',
  projectId: import.meta.env.PUBLIC_FIREBASE_PROJECT_ID || '',
  storageBucket: import.meta.env.PUBLIC_FIREBASE_STORAGE_BUCKET || '',
  messagingSenderId: import.meta.env.PUBLIC_FIREBASE_MESSAGING_SENDER_ID || '',
  appId: import.meta.env.PUBLIC_FIREBASE_APP_ID || ''
};

export const hasFirebaseConfig = () => Boolean(firebaseConfig.apiKey && firebaseConfig.projectId);

let _app = null;
let _db = null;
let _fsMod = null;
let _auth = null;
let _rtdb = null;
let _kitPromise = null;

async function ensureApp() {
  if (!hasFirebaseConfig()) throw new Error('Faltan variables PUBLIC_FIREBASE_* en .env');
  if (_app) return _app;
  const { initializeApp, getApps } = await import('firebase/app');
  _app = getApps()[0] || initializeApp(firebaseConfig);
  return _app;
}

/** Devuelve Firestore + módulo SDK bajo demanda con caché offline segura en incógnito. */
export function getFirestoreKit() {
  if (_db && _fsMod) return Promise.resolve({ db: _db, fs: _fsMod });
  if (_kitPromise) return _kitPromise;

  _kitPromise = (async () => {
    const [app, fs] = await Promise.all([ensureApp(), import('firebase/firestore')]);
    if (!_db) {
      try {
        _db = fs.initializeFirestore(app, {
          localCache: fs.persistentLocalCache({
            tabManager: fs.persistentMultipleTabManager()
          })
        });
      } catch {
        // Fallback limpio cuando IndexedDB no está disponible (ej. incógnito estricto)
        _db = fs.getFirestore(app);
      }
    }
    _fsMod = fs;
    return { db: _db, fs: _fsMod };
  })().catch((err) => {
    _kitPromise = null;
    throw err;
  });

  return _kitPromise;
}

/** Auth lazy (listo para activación futura desde /ajustes sin pesar en primera carga). */
export async function getAuthService() {
  if (_auth) return _auth;
  const [app, { getAuth }] = await Promise.all([ensureApp(), import('firebase/auth')]);
  _auth = getAuth(app);
  return _auth;
}

/** RTDB lazy (mantenido listo para funciones en tiempo real futuras). */
export async function getRtdbService() {
  if (_rtdb) return _rtdb;
  const [app, { getDatabase }] = await Promise.all([ensureApp(), import('firebase/database')]);
  _rtdb = getDatabase(app);
  return _rtdb;
}

export default ensureApp;
