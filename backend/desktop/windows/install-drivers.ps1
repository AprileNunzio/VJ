$ErrorActionPreference = "Stop"
$logDirectory = Join-Path $env:ProgramData "VJ"
New-Item -ItemType Directory -Force -Path $logDirectory | Out-Null
$log = Join-Path $logDirectory "drivers.log"
$vendors = @{ "0403" = "FTDI"; "1A86" = "CH340"; "10C4" = "CP210x" }
$pattern = "VID_(0403|1A86|10C4)"

function Get-PendingDevices {
    Get-PnpDevice -PresentOnly -ErrorAction SilentlyContinue |
        Where-Object { $_.InstanceId -match $pattern -and $_.Status -in @("Error", "Unknown") }
}

function Write-Log([string]$message) {
    Add-Content -Path $log -Value ("{0:s} {1}" -f (Get-Date), $message)
}

$pending = @(Get-PendingDevices)
if ($pending.Count -eq 0) {
    Write-Log "no serial adapters waiting for a driver"
    exit 0
}

pnputil.exe /scan-devices | Out-Null
Start-Sleep -Seconds 20
$still = @(Get-PendingDevices)
foreach ($device in $still) {
    $vendorId = ([regex]::Match($device.InstanceId, $pattern)).Groups[1].Value
    Write-Log ("driver missing for {0} adapter {1}; install it from the manufacturer or enable Windows Update drivers" -f $vendors[$vendorId], $device.InstanceId)
}
if ($still.Count -eq 0) {
    Write-Log "drivers installed by Windows Update"
}
exit 0
