import api from './api';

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

export async function register(name: string, email: string, password: string, role: string, inviteCode?: string) {
  try {
    const response = await api.post('/auth/register', { full_name: name, email, password, role, invite_code: inviteCode });
    return response.data;
  } catch (error) {
    // const user = role === 'supervisor' ? placeholderSupervisor : { ...placeholderUser, name, email };
    // return { user, token: 'placeholder-token' };
    // console.error('Reister Error:', error);
    throw error;
  }
}

export async function fetchSessions(): Promise<any[]> {
  return fetchWithFallback('/sessions'/*, placeholderSessions*/);
}

export async function fetchVideoAnalysisHistory() {
  return fetchWithFallback('/video-analysis/history');
}

export async function fetchAllReviews(): Promise<any[]> {
  // return fetchWithFallback('/supervisor/reviews'/*, placeholderAllReviews*/);
  return fetchWithFallback('/sessions'/*, placeholderAllReviews*/);
}

export async function linkTrainee(email: string) {
  const response = await api.post('/supervisor/trainees', { email });
  return response.data;
}

export async function unlinkTrainee(traineeId: number) {
  await api.delete(`/supervisor/trainees/${traineeId}`);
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
  session_id: number | null;
}

export async function uploadSessionRecording(file: File, sessionId: number) {
  const formData = new FormData();
  formData.append('video', file);
  formData.append('session_id', String(sessionId));
  formData.append('analyse', 'false');   // live events were persisted in real time
  const response = await api.post('/upload/video', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 120000,
  });
  return response.data;
}

export async function getSessionAnnotations(sessionId: string | number) {
  const response = await api.get(`/sessions/${sessionId}/annotations`);
  return response.data;
}

export async function addSessionAnnotation(sessionId: string | number, t_ms: number, kind: string, text: string) {
  const response = await api.post(`/sessions/${sessionId}/annotations`, { t_ms, kind, text });
  return response.data;
}

export async function editSessionEvent(eventId: number, cue: string) {
  const response = await api.patch(`/events/${eventId}`, { cue });
  return response.data;
}

export async function deleteSessionEvent(eventId: number) {
  await api.delete(`/events/${eventId}`);
}

export async function editSessionAnnotation(annotationId: number, t_ms: number, kind: string, text: string) {
  const response = await api.patch(`/annotations/${annotationId}`, { t_ms, kind, text });
  return response.data;
}

export async function deleteSessionAnnotation(annotationId: number) {
  await api.delete(`/annotations/${annotationId}`);
}

export async function deleteSession(sessionId: string | number) {
  await api.delete(`/sessions/${sessionId}`);
}

export async function getSessionEvents(sessionId: string | number) {
  const response = await api.get(`/sessions/${sessionId}/events`);
  return response.data;   // { session_id, task_type, events }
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
    return { ...response.data, video_url: response.data.video_url ?? null, session_id: response.data.session_id ?? null };
  } catch (error) {
    console.error('Upload failed:', error);
    throw error;   // surface the failure — a fake empty result hides broken uploads
  }
}

export async function getSession(sessionId: string) {
  try {
    const response = await api.get(`/sessions/${sessionId}`);
    return response.data;
  } catch (error) {
    console.error('Get Session failed:', error);
    throw error;
  }
}

export async function startStream(sessionId: string) {
  try {
    const response = await api.post(`/sessions/${sessionId}/stream/start`);
    return response.data;
  } catch (error) {
    console.error('Start Stream failed:', error);
    throw error;
  }
}

export async function stopStream(sessionId: string) {
  try {
    const response = await api.post(`/sessions/${sessionId}/stream/stop`);
    return response.data;
  } catch (error) {
    console.error('Stop Stream failed:', error);
    throw error;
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