import ParticleShard from "../three/ParticleShard";

export default function ShardCard({ shard }: any) {
  return (
    <div className="shard-card">
      <ParticleShard imageUrl={shard.coverUrl} />
      <p>{shard.title}</p>
    </div>
  );
}

