import api from './api';
import {
  // placeholderUser,
  // placeholderSupervisor,
  placeholderSessions,
  placeholderTraineeDashboard,
  placeholderAnalysisResult,
  placeholderTraineeProgress,
  placeholderSupervisorStats,
  placeholderAllReviews,
  placeholderAllTrainees,
} from '../data/placeholder';

async function fetchWithFallback<T>(url: string, fallback: T): Promise<T> {
  try {
    const response = await api.get<T>(url);
    return response.data;
  } catch {
    return fallback;
  }
}

export async function login(email: string, password: string, role: string) {
  try {
    const response = await api.post('/auth/login', { email, password, role });
    return response.data;
  } catch (error) {
    // const user = role === 'supervisor' ? placeholderSupervisor : placeholderUser;
    // return { user, token: 'placeholder-token' };
    // console.error('Login Error:', error);
    throw error;
  }
}

export async function register(name: string, email: string, password: string, role: string) {
  try {
    const response = await api.post('/auth/register', { name, email, password, role });
    return response.data;
  } catch (error) {
    // const user = role === 'supervisor' ? placeholderSupervisor : { ...placeholderUser, name, email };
    // return { user, token: 'placeholder-token' };
    // console.error('Reister Error:', error);
    throw error;
  }
}

export async function fetchTraineeDashboard() {
  return fetchWithFallback('/trainee/dashboard', placeholderTraineeDashboard);
}

export async function fetchSessions() {
  return fetchWithFallback('/sessions', placeholderSessions);
}

export async function fetchSession(id: string) {
  const session = placeholderSessions.find(s => s.id === id) || placeholderSessions[0];
  return fetchWithFallback(`/sessions/${id}`, session);
}

export async function fetchAnalysisResult(sessionId: string) {
  return fetchWithFallback(`/analysis/${sessionId}`, placeholderAnalysisResult);
}

export async function fetchTraineeProgress() {
  return fetchWithFallback('/trainee/progress', placeholderTraineeProgress);
}

export async function fetchSupervisorStats() {
  return fetchWithFallback('/supervisor/stats', placeholderSupervisorStats);
}

export async function fetchAllReviews() {
  return fetchWithFallback('/supervisor/reviews', placeholderAllReviews);
}

export async function fetchAllTrainees() {
  return fetchWithFallback('/supervisor/trainees', placeholderAllTrainees);
}

export async function createSession(data: { name: string; date: string; type: string; notes: string; exercises: { name: string; sets: number; reps: number; aiFocus: string }[] }) {
  try {
    const response = await api.post('/sessions', data);
    return response.data;
  } catch (error) {
    // return { id: `session-${Date.now()}`, ...data, status: 'pending' };
    console.error('Create Session Error:', error);
    throw error;
  }
}

export async function uploadVideo(file: File, onProgress?: (pct: number) => void) {
  const formData = new FormData();
  formData.append('video', file);
  try {
    const response = await api.post('/upload/video', formData, {
      onUploadProgress: (e) => {
        if (e.total && onProgress) {
          onProgress(Math.round((e.loaded * 100) / e.total));
        }
      },
    });
    return response.data;
  } catch {
    for (let pct = 0; pct <= 100; pct += 10) {
      await new Promise(r => setTimeout(r, 200));
      if (onProgress) onProgress(Math.min(pct, 100));
    }
    return { url: 'placeholder-video-url.mp4', sessionId: 'session-placeholder' };
  }
}
