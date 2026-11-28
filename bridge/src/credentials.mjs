import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

const credentialScript = (operation, target, username = "", secret = "") => `
$ErrorActionPreference='Stop'
Add-Type @'
using System;
using System.Runtime.InteropServices;
using System.Text;
public static class WinCred {
 [StructLayout(LayoutKind.Sequential, CharSet=CharSet.Unicode)]
 public struct CREDENTIAL {
  public UInt32 Flags;
  public UInt32 Type;
  [MarshalAs(UnmanagedType.LPWStr)] public string TargetName;
  [MarshalAs(UnmanagedType.LPWStr)] public string Comment;
  public System.Runtime.InteropServices.ComTypes.FILETIME LastWritten;
  public UInt32 CredentialBlobSize;
  public IntPtr CredentialBlob;
  public UInt32 Persist;
  [MarshalAs(UnmanagedType.LPWStr)] public string Attribute;
  public UInt32 AttributeCount;
  public IntPtr TargetAlias;
  [MarshalAs(UnmanagedType.LPWStr)] public string UserName;
 }
 [DllImport("Advapi32.dll", EntryPoint="CredWriteW", CharSet=CharSet.Unicode, SetLastError=true)]
 public static extern bool CredWrite([In] ref CREDENTIAL userCredential, [In] UInt32 flags);
 [DllImport("Advapi32.dll", EntryPoint="CredReadW", CharSet=CharSet.Unicode, SetLastError=true)]
 public static extern bool CredRead(string target, UInt32 type, UInt32 reservedFlag, out IntPtr credentialPtr);
 [DllImport("Advapi32.dll", EntryPoint="CredFree", SetLastError=true)]
 public static extern bool CredFree(IntPtr buffer);
}
'@
$target=${JSON.stringify(target)}
if('${operation}' -eq 'read') {
 $ptr=[IntPtr]::Zero
 if(-not [WinCred]::CredRead($target,1,0,[ref]$ptr)){ Write-Output '{}'; exit 0 }
 $c=[Runtime.InteropServices.Marshal]::PtrToStructure($ptr,[type][WinCred+CREDENTIAL])
 $bytes=[byte[]]::new($c.CredentialBlobSize)
 [Runtime.InteropServices.Marshal]::Copy($c.CredentialBlob,$bytes,0,$c.CredentialBlobSize)
 $secret=[Text.Encoding]::UTF8.GetString($bytes)
 [WinCred]::CredFree($ptr)
 Write-Output (@{ username=$c.UserName; secret=$secret } | ConvertTo-Json -Compress)
} else {
 $bytes=[Text.Encoding]::UTF8.GetBytes(${JSON.stringify(secret)})
 $blob=[Runtime.InteropServices.Marshal]::AllocHGlobal($bytes.Length)
 [Runtime.InteropServices.Marshal]::Copy($bytes,0,$blob,$bytes.Length)
 $c=New-Object WinCred+CREDENTIAL
 $c.Type=1
 $c.TargetName=$target
 $c.CredentialBlobSize=[UInt32]$bytes.Length
 $c.CredentialBlob=$blob
 $c.Persist=2
 $c.UserName=${JSON.stringify(username)}
 if(-not [WinCred]::CredWrite([ref]$c,0)){ throw "CredWrite failed: $([Runtime.InteropServices.Marshal]::GetLastWin32Error())" }
 [Runtime.InteropServices.Marshal]::FreeHGlobal($blob)
 Write-Output '{}'
}
`;

export async function writeCredential(target, username, secret) {
	if (process.platform !== "win32") throw new Error("Windows Credential Manager is required");
	await execFileAsync("powershell.exe", ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", credentialScript("write", target, username, secret)], { windowsHide: true, timeout: 15_000 });
}

export async function readCredential(target) {
	if (process.platform !== "win32") throw new Error("Windows Credential Manager is required");
	const { stdout } = await execFileAsync("powershell.exe", ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", credentialScript("read", target)], { windowsHide: true, timeout: 15_000 });
	const text = stdout.trim();
	return text && text !== "{}" ? JSON.parse(text) : null;
}

export async function deleteCredential(target) {
	if (process.platform !== "win32") return;
	await execFileAsync("cmd.exe", ["/d", "/s", "/c", `cmdkey /delete:${target}`], { windowsHide: true, timeout: 15_000 }).catch(() => undefined);
}
