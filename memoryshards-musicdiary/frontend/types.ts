export interface MemoryShard {
  id: string;
  timestamp: number;
  imageUrl: string;
  diaryText: string;
  audioUrl: string;
  mood: 'calm' | 'sad' | 'dreamy' | 'energetic';
  vibeColor: string;
}

export type ViewState = 'landing' | 'creator' | 'gallery' | 'shard-detail';
