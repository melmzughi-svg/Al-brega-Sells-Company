'use strict';
/* Scanning from the scanner installed on this Windows computer (flatbed or document feeder), through Windows Image
   Acquisition (WIA), the scanning service built into Windows. Each page is saved as a JPEG in a private temporary
   folder, handed to the page as data, and the folder is deleted. Nothing is kept on disk. */
const { execFile } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const MAX_PAGES = 50;
const MAX_BYTES = 120 * 1024 * 1024;

/* WIA property ids: 3088 = paper source (1 feeder, 2 flatbed); 6146 = colour intent (1 colour, 2 grayscale, 4 text);
   6147 / 6148 = horizontal / vertical resolution. Error 80210003 = the feeder is empty; 80210006 = the device is busy. */
const SCRIPT = String.raw`param([string]$Out, [string]$Source = 'flatbed', [string]$Color = 'gray', [int]$Dpi = 300, [int]$Max = 50)
$ErrorActionPreference = 'Stop'
$jpeg = '{B96B3CAE-0728-11D3-9D7B-0000F81EF32E}'
function Set-WiaProp($props, [int]$id, $value) {
  foreach ($p in $props) { if ($p.PropertyID -eq $id) { try { $p.Value = $value } catch { }; return } }
}
function Get-Code($err) {
  $e = $err.Exception
  while ($e.InnerException) { $e = $e.InnerException }
  return ('{0:X8}' -f $e.HResult)
}
try {
  $manager = New-Object -ComObject WIA.DeviceManager
  $info = $null
  foreach ($d in $manager.DeviceInfos) { if ($d.Type -eq 1) { $info = $d; break } }
  if (-not $info) { Write-Output 'ERR:no-device'; exit 2 }
  $device = $info.Connect()
  if ($Source -eq 'feeder') { Set-WiaProp $device.Properties 3088 1 } else { Set-WiaProp $device.Properties 3088 2 }
  $intent = 2
  if ($Color -eq 'color') { $intent = 1 } elseif ($Color -eq 'bw') { $intent = 4 }
  $n = 0
  while ($true) {
    $item = $device.Items.Item(1)
    Set-WiaProp $item.Properties 6146 $intent
    Set-WiaProp $item.Properties 6147 $Dpi
    Set-WiaProp $item.Properties 6148 $Dpi
    try { $image = $item.Transfer($jpeg) }
    catch {
      if ($n -gt 0) { break }
      $code = Get-Code $_
      if ($code -eq '80210003') { Write-Output 'ERR:empty' }
      elseif ($code -eq '80210006') { Write-Output 'ERR:busy' }
      else { Write-Output ('ERR:failed:' + $code + ' ' + $_.Exception.Message) }
      exit 3
    }
    if ($image.FormatID -ne $jpeg) {
      $process = New-Object -ComObject WIA.ImageProcess
      $process.Filters.Add($process.FilterInfos.Item('Convert').FilterID)
      $process.Filters.Item(1).Properties.Item('FormatID').Value = $jpeg
      $process.Filters.Item(1).Properties.Item('Quality').Value = 85
      $image = $process.Apply($image)
    }
    $n++
    $image.SaveFile((Join-Path $Out ('page-{0:D3}.jpg' -f $n)))
    if ($Source -ne 'feeder' -or $n -ge $Max) { break }
  }
  Write-Output ('OK:' + $n)
} catch {
  Write-Output ('ERR:failed:' + $_.Exception.Message)
  exit 1
}
`;

let busy = false;

/* Only known values reach the command line. */
function clean(opts) {
  const o = opts && typeof opts === 'object' ? opts : {};
  return {
    source: o.source === 'feeder' ? 'feeder' : 'flatbed',
    color: ['gray', 'color', 'bw'].includes(o.color) ? o.color : 'gray',
    dpi: [150, 200, 300].includes(+o.dpi) ? +o.dpi : 300
  };
}

function run(file, args) {
  return new Promise(resolve => {
    execFile(file, args, { windowsHide: true, timeout: 5 * 60 * 1000, maxBuffer: 1024 * 1024 }, (err, stdout) => {
      resolve({ failed: !!err, out: String(stdout || '').trim() });
    });
  });
}

async function scan(opts) {
  if (process.platform !== 'win32') return { ok: false, error: 'unsupported' };
  if (busy) return { ok: false, error: 'busy' };
  busy = true;
  let dir = '';
  try {
    const o = clean(opts);
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'brega-scan-'));
    const script = path.join(dir, 'scan.ps1');
    fs.writeFileSync(script, '\ufeff' + SCRIPT, 'utf8');
    const ps = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
    const r = await run(ps, ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', script,
      '-Out', dir, '-Source', o.source, '-Color', o.color, '-Dpi', String(o.dpi), '-Max', String(MAX_PAGES)]);
    const last = r.out.split(/\r?\n/).filter(Boolean).pop() || '';
    const names = fs.readdirSync(dir).filter(n => /^page-\d{3}\.jpg$/.test(n)).sort().slice(0, MAX_PAGES);
    if (!names.length) {
      const m = /^ERR:([a-z-]+)(?::(.*))?$/.exec(last);
      return { ok: false, error: m ? m[1] : 'failed', detail: m && m[2] ? m[2].slice(0, 300) : (m ? '' : last.slice(0, 300)) };
    }
    const pages = [];
    let total = 0;
    for (const n of names) {
      const buf = fs.readFileSync(path.join(dir, n));
      total += buf.length;
      if (total > MAX_BYTES) break;
      pages.push({ type: 'image/jpeg', data: buf.toString('base64') });
    }
    return { ok: true, pages };
  } catch (e) {
    return { ok: false, error: 'failed', detail: String((e && e.message) || e).slice(0, 300) };
  } finally {
    busy = false;
    if (dir) { try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) { /* ignore */ } }
  }
}

module.exports = { scan, clean };
