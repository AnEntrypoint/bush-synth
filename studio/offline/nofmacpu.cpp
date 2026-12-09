#include <cstddef>
namespace llvm { class StringRef { public: const char* d; size_t n; }; template<class T, class A> class StringMap; class MallocAllocator; 
namespace sys { StringRef getHostCPUName() { return StringRef{"x86-64-v2", 9}; }
bool getHostCPUFeatures(StringMap<bool, MallocAllocator>&) { return false; } } }
