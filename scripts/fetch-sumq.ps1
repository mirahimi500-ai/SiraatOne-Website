# SUMQ7: official Quran.com (Quran Foundation API v4) text of the Quran verses quoted inside the Quick Summaries,
# for the 7 extra website languages (de, hi, ps, ru, so, sw, ta), same translations as the Duas page.
# Writes scripts\out\sq-<lang>.json and a short report. Run:  powershell -ExecutionPolicy Bypass -File .\scripts\fetch-sumq.ps1
$ErrorActionPreference = 'Stop'
$out = Join-Path $PSScriptRoot 'out'; New-Item -ItemType Directory -Force $out | Out-Null
function Get-Json($u) { $b = (Invoke-WebRequest -UseBasicParsing -Uri $u -Headers @{ 'Accept' = 'application/json' }).RawContentStream.ToArray(); return ([Text.Encoding]::UTF8.GetString($b) | ConvertFrom-Json) }
function Save($obj, $name) { $j = $obj | ConvertTo-Json -Depth 6 -Compress; [IO.File]::WriteAllText((Join-Path $out $name), $j, (New-Object Text.UTF8Encoding $false)) }
$tr = [ordered]@{ de = 27; hi = 122; ps = 118; ru = 45; so = 46; sw = 231; ta = 229 }
$keys = @('1:1','5:3','7:172','10:26','16:24','17:23','17:81','20:114','21:87','22:11','22:40','23:115','23:118','27:30','27:60','28:56','29:2','30:20','30:21','36:58','36:82','38:5','40:28','40:60','41:30','43:22','47:24','49:14','50:30','55:13','77:15','78:2','78:40','79:24','114:4')
$chs = $keys | ForEach-Object { [int]($_ -split ':')[0] } | Sort-Object -Unique
$rep = @()
foreach ($l in $tr.Keys) {
  try {
    $qv = [ordered]@{}; $meta = $null
    foreach ($ch in $chs) {
      $r = Get-Json "https://api.quran.com/api/v4/quran/translations/$($tr[$l])?chapter_number=$ch"
      $meta = $r.meta; $i = 0
      foreach ($t in $r.translations) { $i++; $k = "${ch}:$i"; if ($keys -contains $k) { $qv[$k] = (($t.text -replace '<sup[^>]*>.*?</sup>', '') -replace '<[^>]+>', '').Trim() } }
    }
    Save ([ordered]@{ id = $tr[$l]; name = $meta.translation_name; author = $meta.author_name; qv = $qv }) "sq-$l.json"
    $rep += "$l : summary verses $($qv.Count)/$($keys.Count), translation $($meta.translation_name)"
  } catch { $rep += "$l : FAIL $($_.Exception.Message)" }
}
[IO.File]::WriteAllLines((Join-Path $out 'sq-report.txt'), $rep)
$rep
