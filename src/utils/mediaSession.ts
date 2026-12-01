class MediaSessionManager {
  private camStream: MediaStream | null = null;
  private screenStream: MediaStream | null = null;

  getCamStream(): MediaStream | null {
    return this.camStream;
  }

  setCamStream(stream: MediaStream | null) {
    if (this.camStream && this.camStream !== stream) {
      this.camStream.getTracks().forEach((t) => t.stop());
    }
    this.camStream = stream;
  }

  getScreenStream(): MediaStream | null {
    return this.screenStream;
  }

  setScreenStream(stream: MediaStream | null) {
    if (this.screenStream && this.screenStream !== stream) {
      this.screenStream.getTracks().forEach((t) => t.stop());
    }
    this.screenStream = stream;
  }

  isCamLive(): boolean {
    return Boolean(
      this.camStream &&
        this.camStream.getVideoTracks().some((t) => t.readyState === 'live') &&
        this.camStream.getAudioTracks().some((t) => t.readyState === 'live')
    );
  }

  isScreenLive(): boolean {
    return Boolean(
      this.screenStream &&
        this.screenStream.getVideoTracks().some((t) => t.readyState === 'live')
    );
  }

  stopAll() {
    this.camStream?.getTracks().forEach((t) => t.stop());
    this.camStream = null;
    this.screenStream?.getTracks().forEach((t) => t.stop());
    this.screenStream = null;
  }
}

export const mediaSession = new MediaSessionManager();
