// WebAssembly SIMD. No allocator or standard library. Entries and matrices use
// the same world space as Three.js. The renderer keeps its own persistent buffers.
namespace {
using V = float __attribute__((ext_vector_type(4)));
using U = unsigned;
constexpr U capacity = 16384, groups = 10;
struct Record { V home, pose, tint; };
struct Bounds { V x, y, z, marching; };
struct Instance { Record now; V oldHome, oldAction, blend; };
static_assert(sizeof(Record) == 48 && sizeof(Instance) == 96);
Record source[capacity];
unsigned char carriers[capacity];
Bounds blocks[capacity / 4];
V planes[6];
U count, sizes[groups], offsets[groups], previous[groups], previousStart[groups];
unsigned short visible[capacity], ordered[capacity], last[capacity];
unsigned char labels[capacity];
Instance packed[capacity];

inline V splat(float f) { return V{f,f,f,f}; }
inline V square(V v) { return v*v; }
}

// All pointers refer to fixed-size regions in this instance's linear memory.
#define EXPORT(name) extern "C" __attribute__((export_name(#name)))
EXPORT(groupCount) U groupCount() { return groups; }
EXPORT(limit) U limit() { return capacity; }
EXPORT(records) Record* records() { return source; }
EXPORT(types) unsigned char* types() { return carriers; }
EXPORT(camera) V* camera() { return planes; }
EXPORT(lengths) U* lengths() { return sizes; }
EXPORT(output) Instance* output() { return packed; }
EXPORT(ids) unsigned short* ids() { return ordered; }

EXPORT(indexField) U indexField(U n) {
  count = n <= capacity ? n : 0;
  for (U k=0; k<groups; ++k) previous[k] = ~0u;
  for (U i=0; i<count; ++i) {
    const Record& soldier = source[i];
    Bounds& b = blocks[i/4];
    b.x[i%4] = soldier.home.x;
    b.y[i%4] = soldier.home.y + .9f;
    b.z[i%4] = soldier.home.z;
    b.marching[i%4] = soldier.pose.w == 80 ? (soldier.home.x > 0 ? 1.f : -1.f) : 0.f;
  }
  return count;
}

EXPORT(cull) U cull(float x, float y, float z, float far, float lod, float shift, float slack) {
  // Four people at once. Inflate only along the marching axis by the maximum
  // deviation from the midpoint of the shader's current surge interval.
  U n=0;
  for (U k=0; k<groups; ++k) sizes[k]=0;
  for (U i=0; i<count; i+=4) {
    const Bounds& b = blocks[i/4];
    V px = b.x - b.marching * shift;
    V reach = square(b.marching) * slack;
    V d2 = square(px-x) + square(b.y-y-.9f) + square(b.z-z);
    auto keep = d2 <= square(splat(far + 2.8f) + reach);
    for (V p : planes) {
      const V side = px*p.x + b.y*p.y + b.z*p.z + p.w;
      keep &= side >= (-2.8f - reach*__builtin_fabsf(p.x));
    }
    U mask = __builtin_wasm_bitmask_i32x4(keep);
    while (mask) {
      const U lane = __builtin_ctz(mask), j=i+lane;
      mask &= mask-1;
      if (j>=count) break;
      const float d = d2[lane] / (lod*lod);
      // Two identities per near tier, then two shared silhouettes. Preserve
      // the close-up floor even with the Performance preset's tighter LOD.
      const float worldD = d2[lane];
      const U band = d>32.9476f ? (worldD>90.25f ? 6 : 4)
                     : d>9.61f && worldD>9.9225f ? 2 : 0;
      const U label = d>2025 ? 9 : d>324 ? 8 : band + carriers[j];
      visible[n++] = j;
      labels[j] = label;
      ++sizes[label];
    }
  }
  U total=0;
  for (U k=0;k<groups;++k) {
    offsets[k] = total;
    total += sizes[k];
  }
  for (U a=0; a<n; ++a) {
    const U id = visible[a];
    ordered[offsets[labels[id]]++] = id;
  }
  // Exact membership comparison. An unchanged bucket needs no GL buffer upload.
  U changed=0;
  for (U k=0, begin=0; k<groups; begin=offsets[k++]) {
    bool dirty = sizes[k] != previous[k] || begin != previousStart[k];
    previousStart[k] = begin;
    for (U i=begin; !dirty && i<offsets[k]; ++i) dirty = last[i] != ordered[i];
    previous[k] = sizes[k];
    if (dirty) {
      changed |= 1u<<k;
      for (U i=begin; i<offsets[k]; ++i) {
        last[i] = ordered[i];
        if (k < 8) {
          packed[i].now = source[ordered[i]];
          packed[i].oldHome = packed[i].now.home;
          packed[i].oldAction = V{};
          packed[i].blend = V{};
        } else {
          // Far figures have neither previous poses nor a motion-vector pass.
          const U item = begin + (i-begin)/2;
          if ((i-begin)%2 == 0) packed[item].now = source[ordered[i]];
          else {
            const Record& src = source[ordered[i]];
            packed[item].oldHome = src.home;
            packed[item].oldAction = src.pose;
            packed[item].blend = src.tint;
          }
        }
      }
    }
  }
  return changed;
}
