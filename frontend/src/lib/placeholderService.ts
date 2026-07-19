import api from './api';
import {
  // placeholderUser,
  // placeholderSupervisor,
  placeholderSessions,
  placeholderTraineeDashboard,
  placeholderAnalysisResult,
  placeholderTraineeDetail,
  placeholderSupervisorStats,
  placeholderVideoAnalysisHistory,
  // placeholderAllReviews,
  // placeholderAllTrainees,
} from '../data/placeholder';

async function fetchWithFallback<T>(url: string, fallback?: T): Promise<T> {
  try {
    const response = await api.get<T>(url);
    return response.data;
  } catch {
    if (fallback !== undefined) {
      return fallback;
    }
    throw new Error(`Failed to fetch from ${url}`);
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

export async function fetchSessions(): Promise<any[]> {
  return fetchWithFallback('/sessions'/*, placeholderSessions*/);
}

export async function fetchSession(id: string) {
  const session = placeholderSessions.find(s => s.id === id) || placeholderSessions[0];
  return fetchWithFallback(`/sessions/${id}`, session);
}

export async function fetchAnalysisResult(sessionId: string) {
  return fetchWithFallback(`/analysis/${sessionId}`, placeholderAnalysisResult);
}

export async function fetchTraineeDetail() {
  return fetchWithFallback('/trainee/detail', placeholderTraineeDetail);
}

export async function fetchVideoAnalysisHistory() {
  return fetchWithFallback('/video-analysis/history', placeholderVideoAnalysisHistory);
}

export async function fetchSupervisorStats() {
  return fetchWithFallback('/supervisor/stats', placeholderSupervisorStats);
}

export async function fetchAllReviews(): Promise<any[]> {
  // return fetchWithFallback('/supervisor/reviews'/*, placeholderAllReviews*/);
  return fetchWithFallback('/sessions'/*, placeholderAllReviews*/);
}

export async function fetchAllTrainees(): Promise<any[]> {
  return fetchWithFallback('/supervisor/trainees'/*, placeholderAllTrainees*/);
}

export async function createSession(data: { task_type: string }) {
  try {
    const response = await api.post('/sessions', data);
    return response.data;
  } catch (error) {
    // return { id: `session-${Date.now()}`, ...data, status: 'pending' };
    console.error('Create Session Error:', error);
    throw error;
  }
}

export interface UploadResult {
  task_type: string;
  count: number;
  events: any[];
  video_url: string | null;
}

export async function uploadVideo(file: File, onProgress?: (pct: number) => void, taskType: string = 'sweep'): Promise<UploadResult> {
  const formData = new FormData();
  formData.append('video', file);
  formData.append('task_type', taskType);
  try {
    const response = await api.post('/upload/video', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 300000,
      onUploadProgress: (e) => {
        if (e.total && onProgress) {
          onProgress(Math.round((e.loaded * 100) / e.total));
        }
      },
    });
    return { ...response.data, video_url: response.data.video_url ?? null };
  } catch {
    for (let pct = 0; pct <= 100; pct += 10) {
      await new Promise(r => setTimeout(r, 200));
      if (onProgress) onProgress(Math.min(pct, 100));
    }
    return { task_type: taskType, count: 0, events: [], video_url: null };
  }
}

export async function getSession(sessionId: string) {
  try {
    const response = await api.get(`/sessions/${sessionId}`);
    return response.data;
  } catch (error) {
    console.warn('Get Session API failed, using placeholder data:', error);
    const fallbackSession = placeholderSessions.find(s => s.id === sessionId);
    if (fallbackSession) {
      return fallbackSession;
    }
    return {
      id: sessionId,
      task_type: 'hand',
      status: 'active',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    };
  }
}

export async function startStream(sessionId: string) {
  try {
    const response = await api.post(`/sessions/${sessionId}/stream/start`);
    return response.data;
  } catch (error) {
    console.warn('Start Stream API failed, using placeholder data:', error);
    return {
      status: 'streaming',
      message: 'Stream started (placeholder)',
      sessionId,
      started_at: new Date().toISOString()
    };
  }
}

export async function stopStream(sessionId: string) {
  try {
    const response = await api.post(`/sessions/${sessionId}/stream/stop`);
    return response.data;
  } catch (error) {
    console.warn('Stop Stream API failed, using placeholder data:', error);
    return {
      id: sessionId,
      status: 'ended',
      message: 'Stream stopped (placeholder)',
      ended_at: new Date().toISOString()
    };
  }
}

export async function startWebRTCSession(sessionId: string, sdpOffer: RTCSessionDescription | null) {
  try {
    const response = await api.post(`/sessions/${sessionId}/webrtc/offer`, {
      sdp: sdpOffer
    });
    return response.data;
  } catch (error) {
    console.warn('WebRTC offer failed, using placeholder:', error);
    throw error;
    /*
    return {
      sdp: {
        type: 'answer',
        sdp: 'v=0\r\no=- 0 0 IN IP4 127.0.0.1\r\ns=-\r\nt=0 0\r\na=group:BUNDLE 0\r\na=msid-semantic: WMS\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\nc=IN IP4 0.0.0.0\r\na=rtcp:9 IN IP4 0.0.0.0\r\na=ice-ufrag:placeholder\r\na=ice-pwd:placeholder\r\na=fingerprint:sha-256 00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00\r\na=setup:active\r\na=mid:0\r\na=sendrecv\r\na=rtpmap:111 opus/48000/2\r\na=ssrc:123456789 cname:placeholder\r\n'
      }
    };
    */
  }
}

export async function sendIceCandidate(sessionId: string, candidate: RTCIceCandidate) {
  try {
    const response = await api.post(`/sessions/${sessionId}/webrtc/ice`, {
      candidate: candidate
    });
    return response.data;
  } catch (error) {
    console.warn('Send ICE candidate failed:', error);
    return { success: true };
  }
}