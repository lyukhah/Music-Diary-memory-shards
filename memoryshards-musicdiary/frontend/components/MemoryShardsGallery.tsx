import React from "react";
import { MemoryShard } from "../types";
import { Trash2 } from "lucide-react";

interface Props {
  shards: MemoryShard[];
  onDelete: (id: string) => void;
}

export const MemoryShardsGallery: React.FC<Props> = ({ shards, onDelete }) => {
  return (
    <div className="w-full max-w-7xl mx-auto px-6 py-32">
      <div className="mb-20">
        <h2 className="text-sm uppercase tracking-[0.5em] text-white/40 mb-2">
          Archive
        </h2>
        <div className="h-px w-20 bg-white/40" />
      </div>

      {shards.length === 0 ? (
        <div className="h-[40vh] flex items-center justify-center border border-white/10">
          <p className="text-white/20 uppercase tracking-widest text-xs">
            Void is empty
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-0.5 bg-white/10 border border-white/10">
          {shards.map((shard) => (
            <div
              key={shard.id}
              className="group relative bg-black p-8 hover:bg-zinc-900 transition-colors duration-500"
            >
              <div className="aspect-square grayscale hover:grayscale-0 transition-all duration-700 mb-8 overflow-hidden">
                <img
                  src={shard.imageUrl}
                  alt="Memory shard"
                  className="w-full h-full object-cover scale-100 group-hover:scale-105 transition-transform duration-700"
                />
              </div>

              <div className="space-y-6">
                <div className="flex justify-between items-start">
                  <div>
                    <span className="text-[10px] uppercase tracking-[0.3em] text-white/40 block mb-1">
                      {new Date(shard.timestamp).toLocaleDateString()}
                    </span>
                    <h3 className="text-lg font-light tracking-tight capitalize">
                      {shard.mood}
                    </h3>
                  </div>

                  <button
                    onClick={() => onDelete(shard.id)}
                    className="text-white/20 hover:text-white transition-colors"
                    aria-label="Delete shard"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                <p className="text-sm text-white/60 font-light leading-relaxed min-h-[4.5rem]">
                  {shard.diaryText}
                </p>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
