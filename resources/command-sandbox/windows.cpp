// Trusted launcher for one disposable workspace. Compiled by the Windows
// desktop build.
#define _WIN32_WINNT 0x0a00
#define WIN32_LEAN_AND_MEAN
#include <aclapi.h>
#include <algorithm>
#include <cstdio>
#include <sddl.h>
#include <stdexcept>
#include <string>
#include <userenv.h>
#include <vector>
#include <windows.h>
#pragma comment(lib, "advapi32.lib")
#pragma comment(lib, "userenv.lib")

static void fail(const char *op, DWORD error = GetLastError()) {
  throw std::runtime_error(std::string(op) + " (Windows error " +
                           std::to_string(error) + ")");
}
struct Handle {
  HANDLE h = nullptr;
  ~Handle() {
    if (h && h != INVALID_HANDLE_VALUE)
      CloseHandle(h);
  }
  Handle() = default;
  Handle(const Handle &) = delete;
};
struct Attributes {
  std::vector<BYTE> bytes;
  LPPROC_THREAD_ATTRIBUTE_LIST list;
  explicit Attributes(DWORD count) {
    SIZE_T size = 0;
    InitializeProcThreadAttributeList(nullptr, count, 0, &size);
    bytes.resize(size);
    list = reinterpret_cast<LPPROC_THREAD_ATTRIBUTE_LIST>(bytes.data());
    if (!InitializeProcThreadAttributeList(list, count, 0, &size))
      fail("Initialize attributes");
  }
  void add(DWORD_PTR key, void *value, SIZE_T size) {
    if (!UpdateProcThreadAttribute(list, 0, key, value, size, nullptr, nullptr))
      fail("Set launch attribute");
  }
  ~Attributes() { DeleteProcThreadAttributeList(list); }
};
struct Identity {
  PSID sid = nullptr;
  std::wstring name;
  explicit Identity(const wchar_t *id) : name(id) {
    HRESULT hr = CreateAppContainerProfile(id, id, L"PilotDeck command",
                                           nullptr, 0, &sid);
    if (FAILED(hr))
      fail("Create task identity", hr);
  }
  ~Identity() {
    DeleteAppContainerProfile(name.c_str());
    FreeSid(sid);
  }
};
// This is called only on fresh, Gateway-owned paths before the child starts.
static void grantWorkspace(const std::wstring &path, PSID sid) {
  PACL oldAcl = nullptr, acl = nullptr;
  PSECURITY_DESCRIPTOR descriptor = nullptr;
  DWORD err = GetNamedSecurityInfoW(path.c_str(), SE_FILE_OBJECT,
                                    DACL_SECURITY_INFORMATION, nullptr, nullptr,
                                    &oldAcl, nullptr, &descriptor);
  if (err)
    fail("Read workspace permissions", err);
  EXPLICIT_ACCESSW access{};
  access.grfAccessPermissions = FILE_GENERIC_READ | FILE_GENERIC_WRITE |
                                FILE_GENERIC_EXECUTE | DELETE |
                                FILE_DELETE_CHILD;
  access.grfAccessMode = GRANT_ACCESS;
  access.grfInheritance = SUB_CONTAINERS_AND_OBJECTS_INHERIT;
  BuildTrusteeWithSidW(&access.Trustee, sid);
  err = SetEntriesInAclW(1, &access, oldAcl, &acl);
  if (!err)
    err = SetNamedSecurityInfoW(const_cast<wchar_t *>(path.c_str()),
                                SE_FILE_OBJECT, DACL_SECURITY_INFORMATION,
                                nullptr, nullptr, acl, nullptr);
  LocalFree(descriptor);
  if (acl)
    LocalFree(acl);
  if (err)
    fail("Grant task workspace", err);
  PSECURITY_DESCRIPTOR low = nullptr;
  if (!ConvertStringSecurityDescriptorToSecurityDescriptorW(
          L"S:(ML;OICI;NW;;;LW)", SDDL_REVISION_1, &low, nullptr))
    fail("Create integrity label");
  BOOL present, defaulted;
  PACL label = nullptr;
  if (!GetSecurityDescriptorSacl(low, &present, &label, &defaulted))
    fail("Read integrity label");
  err = SetNamedSecurityInfoW(const_cast<wchar_t *>(path.c_str()),
                              SE_FILE_OBJECT, LABEL_SECURITY_INFORMATION,
                              nullptr, nullptr, nullptr, label);
  LocalFree(low);
  if (err)
    fail("Set workspace integrity", err);
}
static void inherit(HANDLE src, Handle &out) {
  if (!DuplicateHandle(GetCurrentProcess(), src, GetCurrentProcess(), &out.h, 0,
                       TRUE, DUPLICATE_SAME_ACCESS))
    fail("Duplicate stdio");
}
// CreateProcess needs the broker's normal user environment while constructing a
// lowbox token. Pass a separate, explicit environment block to the workload.
static std::vector<wchar_t> environment(const std::wstring &dir,
                                        const std::wstring &shell) {
  wchar_t windows[MAX_PATH];
  if (!GetWindowsDirectoryW(windows, MAX_PATH))
    fail("Get Windows directory");
  const std::wstring system = std::wstring(windows) + L"\\System32";
  const std::wstring temp = dir + L"\\.tmp";
  std::wstring node = temp + L"\\node.exe";
  std::replace(node.begin(), node.end(), L'\\', L'/');
  const std::wstring paths =
      shell.substr(0, shell.find_last_of(L"\\/")) + L";" + temp + L";" + system;
  std::vector<std::wstring> values = {
      L"APPDATA=" + temp,
      L"ComSpec=" + system + L"\\cmd.exe",
      L"HOME=" + dir,
      L"LOCALAPPDATA=" + temp,
      L"NODE=" + node,
      L"NODE_OPTIONS=--preserve-symlinks --preserve-symlinks-main",
      L"PATH=" + paths,
      L"PATHEXT=.COM;.EXE;.BAT;.CMD",
      L"SystemRoot=" + std::wstring(windows),
      L"TEMP=" + temp,
      L"TMP=" + temp,
      L"USERPROFILE=" + dir,
      L"WINDIR=" + std::wstring(windows),
      L"WORKSPACE=" + dir};
  std::vector<wchar_t> block;
  for (const auto &value : values) {
    block.insert(block.end(), value.begin(), value.end());
    block.push_back(0);
  }
  block.push_back(0);
  return block;
}
// A cloud process has stopped before this walk. Do not hand any reparse
// points (including Windows-only tags) back to Node's filesystem importer.
static void inspectTree(const std::wstring &path, unsigned depth,
                        size_t &entries) {
  if (depth > 100 || ++entries > 4096)
    fail("Workspace exceeds entry limit", ERROR_BUFFER_OVERFLOW);
  DWORD attributes = GetFileAttributesW(path.c_str());
  if (attributes == INVALID_FILE_ATTRIBUTES ||
      (attributes & FILE_ATTRIBUTE_REPARSE_POINT))
    fail("Unsafe workspace entry", ERROR_INVALID_DATA);
  if (!(attributes & FILE_ATTRIBUTE_DIRECTORY))
    return;
  WIN32_FIND_DATAW file{};
  HANDLE find = FindFirstFileW((path + L"\\*").c_str(), &file);
  if (find == INVALID_HANDLE_VALUE) {
    if (GetLastError() == ERROR_FILE_NOT_FOUND)
      return;
    fail("Inspect workspace directory");
  }
  try {
    do {
      if (wcscmp(file.cFileName, L".") && wcscmp(file.cFileName, L".."))
        inspectTree(path + L"\\" + file.cFileName, depth + 1, entries);
    } while (FindNextFileW(find, &file));
    if (GetLastError() != ERROR_NO_MORE_FILES)
      fail("Enumerate workspace");
  } catch (...) {
    FindClose(find);
    throw;
  }
  FindClose(find);
}
// The Gateway normally removes the checked tree. If it dies, the broker owns
// cleanup. Never recurse across a reparse point, even when validation failed.
static void removeTree(const std::wstring &path) {
  const DWORD attr = GetFileAttributesW(path.c_str());
  if (attr == INVALID_FILE_ATTRIBUTES)
    return;
  if (!(attr & FILE_ATTRIBUTE_DIRECTORY)) {
    DeleteFileW(path.c_str());
    return;
  }
  if (!(attr & FILE_ATTRIBUTE_REPARSE_POINT)) {
    WIN32_FIND_DATAW file{};
    HANDLE find = FindFirstFileW((path + L"\\*").c_str(), &file);
    if (find != INVALID_HANDLE_VALUE) {
      do {
        if (wcscmp(file.cFileName, L".") && wcscmp(file.cFileName, L".."))
          removeTree(path + L"\\" + file.cFileName);
      } while (FindNextFileW(find, &file));
      FindClose(find);
    }
  }
  RemoveDirectoryW(path.c_str());
}
static int run(int argc, wchar_t **argv) {
  // All parameters come from Gateway. The model command is inside the script.
  if (argc != 6)
    fail("Invalid sandbox arguments", ERROR_INVALID_PARAMETER);
  wchar_t system[MAX_PATH];
  const UINT length = GetSystemDirectoryW(system, MAX_PATH);
  if (!length || length >= MAX_PATH)
    fail("Find system shell");
  const std::wstring dir = argv[1], shell = std::wstring(system) + L"\\cmd.exe",
                     script = argv[2];
  Identity identity(argv[3]);
  grantWorkspace(dir, identity.sid);
  Handle parent, job, child, thread, in, out, err;
  parent.h = OpenProcess(SYNCHRONIZE, FALSE, wcstoul(argv[4], nullptr, 10));
  if (!parent.h)
    fail("Open Gateway lifetime handle");
  job.h = CreateJobObjectW(nullptr, nullptr);
  if (!job.h)
    fail("Create task job");
  JOBOBJECT_EXTENDED_LIMIT_INFORMATION limits{};
  limits.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE |
                                            JOB_OBJECT_LIMIT_ACTIVE_PROCESS |
                                            JOB_OBJECT_LIMIT_JOB_MEMORY;
  limits.BasicLimitInformation.ActiveProcessLimit = 64;
  limits.JobMemoryLimit = static_cast<SIZE_T>(768) * 1024 * 1024;
  if (!SetInformationJobObject(job.h, JobObjectExtendedLimitInformation,
                               &limits, sizeof(limits)))
    fail("Restrict task job");
  SECURITY_ATTRIBUTES sa{sizeof(sa), nullptr, TRUE};
  const bool multiline = script == L".tmp\\command.cmd";
  if (!multiline && script != L".tmp\\command.utf16")
    fail("Invalid command input", ERROR_INVALID_PARAMETER);
  const std::wstring input = multiline ? dir + L"\\" + script : L"NUL";
  in.h = CreateFileW(input.c_str(), GENERIC_READ,
                     FILE_SHARE_READ | FILE_SHARE_WRITE | FILE_SHARE_DELETE,
                     &sa, OPEN_EXISTING, 0, nullptr);
  if (in.h == INVALID_HANDLE_VALUE)
    fail("Open sandbox stdin");
  inherit(GetStdHandle(STD_OUTPUT_HANDLE), out);
  inherit(GetStdHandle(STD_ERROR_HANDLE), err);
  HANDLE stdio[] = {in.h, out.h, err.h};
  // Node initializes WinSock at startup. Its system configuration is readable
  // by registryRead. Network client/server capabilities are never granted.
  using Derive = BOOL(WINAPI *)(LPCWSTR, PSID **, DWORD *, PSID **, DWORD *);
  auto derive = reinterpret_cast<Derive>(GetProcAddress(
      GetModuleHandleW(L"kernelbase.dll"), "DeriveCapabilitySidsFromName"));
  PSID *groups = nullptr, *sids = nullptr;
  DWORD groupCount = 0, sidCount = 0;
  if (!derive ||
      !derive(L"registryRead", &groups, &groupCount, &sids, &sidCount) ||
      sidCount != 1)
    fail("Derive restricted registry capability");
  SID_AND_ATTRIBUTES registryRead{sids[0], SE_GROUP_ENABLED};
  SECURITY_CAPABILITIES caps{};
  caps.Capabilities = &registryRead;
  caps.CapabilityCount = 1;
  caps.AppContainerSid = identity.sid;
  DWORD lpac = PROCESS_CREATION_ALL_APPLICATION_PACKAGES_OPT_OUT;
  Attributes attrs(4);
  attrs.add(PROC_THREAD_ATTRIBUTE_SECURITY_CAPABILITIES, &caps, sizeof(caps));
  attrs.add(PROC_THREAD_ATTRIBUTE_ALL_APPLICATION_PACKAGES_POLICY, &lpac,
            sizeof(lpac));
  attrs.add(PROC_THREAD_ATTRIBUTE_JOB_LIST, &job.h, sizeof(job.h));
  attrs.add(PROC_THREAD_ATTRIBUTE_HANDLE_LIST, stdio, sizeof(stdio));
  STARTUPINFOEXW start{};
  start.StartupInfo.cb = sizeof(start);
  start.StartupInfo.dwFlags = STARTF_USESTDHANDLES;
  start.StartupInfo.hStdInput = in.h;
  start.StartupInfo.hStdOutput = out.h;
  start.StartupInfo.hStdError = err.h;
  start.lpAttributeList = attrs.list;
  // Noninteractive input avoids cmd's host-dependent batch-file policy on
  // Windows 11 ARM. The child reads command text from an inherited file handle.
  std::wstring args = L"\"" + shell + L"\" /d /q /k prompt $S";
  if (!multiline) {
    Handle source;
    source.h = CreateFileW((dir + L"\\" + script).c_str(), GENERIC_READ,
                           FILE_SHARE_READ, nullptr, OPEN_EXISTING,
                           FILE_ATTRIBUTE_NORMAL, nullptr);
    if (source.h == INVALID_HANDLE_VALUE)
      fail("Open command");
    DWORD bytes = GetFileSize(source.h, nullptr);
    if (bytes > 16000 || bytes % sizeof(wchar_t))
      fail("Windows command line too long", ERROR_INVALID_DATA);
    std::wstring body(bytes / sizeof(wchar_t), L'\0');
    DWORD read = 0;
    if (!ReadFile(source.h, body.data(), bytes, &read, nullptr) ||
        read != bytes)
      fail("Read command");
    args = L"\"" + shell + L"\" /d /q /s /c \"" + body + L"\"";
  }
  // Receipt is outside the grant, held without sharing until the broker exits.
  Handle receipt;
  receipt.h = CreateFileW(argv[5], GENERIC_WRITE | DELETE, 0, nullptr,
                          CREATE_NEW, FILE_ATTRIBUTE_NORMAL, nullptr);
  if (receipt.h == INVALID_HANDLE_VALUE)
    fail("Open completion receipt");
  auto env = environment(dir, shell);
  PROCESS_INFORMATION pi{};
  if (!CreateProcessW(shell.c_str(), &args[0], nullptr, nullptr, TRUE,
                      CREATE_NO_WINDOW | EXTENDED_STARTUPINFO_PRESENT |
                          CREATE_SUSPENDED | CREATE_UNICODE_ENVIRONMENT,
                      env.data(), dir.c_str(), &start.StartupInfo, &pi))
    fail("Launch isolated shell");
  child.h = pi.hProcess;
  thread.h = pi.hThread;
  Handle token;
  if (!OpenProcessToken(child.h, TOKEN_QUERY, &token.h))
    fail("Inspect sandbox token");
  DWORD actual = 0, size = 0;
  if (!GetTokenInformation(token.h, TokenIsAppContainer, &actual,
                           sizeof(actual), &size) ||
      !actual)
    fail("Verify AppContainer token");
  GetTokenInformation(token.h, TokenAppContainerSid, nullptr, 0, &size);
  std::vector<BYTE> package(size);
  if (!GetTokenInformation(token.h, TokenAppContainerSid, package.data(), size,
                           &size) ||
      !EqualSid(
          reinterpret_cast<TOKEN_APPCONTAINER_INFORMATION *>(package.data())
              ->TokenAppContainer,
          identity.sid))
    fail("Verify task identity");
  if (ResumeThread(thread.h) == (DWORD)-1)
    fail("Resume isolated shell");
  HANDLE waits[] = {child.h, parent.h};
  const ULONGLONG deadline = GetTickCount64() + 300000;
  DWORD waited = WAIT_TIMEOUT;
  while (GetTickCount64() < deadline) {
    waited = WaitForMultipleObjects(2, waits, FALSE, 100);
    if (waited != WAIT_TIMEOUT)
      break;
    DWORD count = 0;
    if (!PeekNamedPipe(GetStdHandle(STD_INPUT_HANDLE), nullptr, 0, nullptr,
                       &count, nullptr) ||
        count > 0)
      break;
  }
  DWORD code = 1;
  if (waited == WAIT_OBJECT_0 && !GetExitCodeProcess(child.h, &code))
    fail("Read sandbox exit status");
  if (!TerminateJobObject(job.h, 1))
    fail("Stop task processes");
  JOBOBJECT_BASIC_ACCOUNTING_INFORMATION usage{};
  do {
    if (!QueryInformationJobObject(job.h, JobObjectBasicAccountingInformation,
                                   &usage, sizeof(usage), nullptr))
      fail("Drain task job");
    if (usage.ActiveProcesses)
      Sleep(10);
  } while (usage.ActiveProcesses);
  if (waited != WAIT_OBJECT_0 ||
      WaitForSingleObject(parent.h, 0) == WAIT_OBJECT_0) {
    FILE_DISPOSITION_INFO dispose{TRUE};
    SetFileInformationByHandle(receipt.h, FileDispositionInfo, &dispose,
                               sizeof(dispose));
    for (unsigned i = 0; i != 12; ++i) {
      removeTree(dir);
      if (GetFileAttributesW(dir.c_str()) == INVALID_FILE_ATTRIBUTES)
        break;
      Sleep(50 * (i + 1));
    }
    fail("Gateway exited, command cancelled or timed out", ERROR_CANCELLED);
  }
  try {
    size_t entries = 0;
    inspectTree(dir, 0, entries);
  } catch (...) {
    removeTree(dir);
    throw;
  }
  DWORD written = 0;
  if (!WriteFile(receipt.h, "done", 4, &written, nullptr) || written != 4)
    fail("Record completion");
  return static_cast<int>(code);
}
int wmain(int argc, wchar_t **argv) {
  try {
    return run(argc, argv);
  } catch (const std::exception &error) {
    fprintf(stderr, "PilotDeck sandbox: %s\n", error.what());
    return 125;
  }
}
