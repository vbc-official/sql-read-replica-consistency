<#
.SYNOPSIS
PowerShell runner for standalone skill repository sql-read-replica-consistency.
#>
[CmdletBinding()]
param(
    [ValidateSet('Info', 'Checklist', 'Template', 'Validate', 'InstallLocal')]
    [string]$Mode = 'Info',
    [string]$Path = '',
    [string]$TargetDir = '.agents/skills/sql-read-replica-consistency'
)

$ErrorActionPreference = 'Stop'
$SkillId = '072'
$SkillSlug = 'sql-read-replica-consistency'
$RepoUrl = 'https://github.com/vbc-official/sql-read-replica-consistency.git'

$RequiredInputs = @(
    @{ Field = 'Replication Topology'; Detail = 'PostgreSQL streaming/logical replicas, Aurora/RDS readers, or MySQL async replicas.' },
    @{ Field = 'Consistency SLA'; Detail = 'Acceptable staleness window per endpoint (0 ms for auth/checkout, 5s for feeds, 5m for reports).' },
    @{ Field = 'App Routing Layer'; Detail = 'ORM/framework middleware, PgBouncer/ProxySQL, or custom read/write splitter.' },
    @{ Field = 'Analytics Impact'; Detail = 'Whether heavy BI queries run on the same replica as user-facing reads.' }
)
$Checklist = @(
    'Endpoint consistency classification table (Primary-Only vs Replica-Eligible).',
    'Read-your-own-writes middleware (sticky window or LSN check) with primary fallback.',
    'PostgreSQL replica config (hot_standby_feedback, max_standby_streaming_delay).',
    'Lag monitoring query and automatic pool-removal threshold.'
)

switch ($Mode) {
    'Info' {
        [PSCustomObject]@{
            Id = $SkillId
            Slug = $SkillSlug
            Title = 'Handling Read-Replica Lag and Read-Your-Own-Writes Consistency'
            Category = 'Database & SQL Engineering'
            RequiredInputs = $RequiredInputs.Count
            ChecklistItems = $Checklist.Count
            CloneCommand = "git clone $RepoUrl $TargetDir"
        } | Format-List
    }
    'Checklist' {
        for ($i = 0; $i -lt $Checklist.Count; $i++) {
            Write-Output ("{0}. [ ] {1}" -f ($i + 1), $Checklist[$i])
        }
    }
    'Template' {
        $outPath = if ($Path) { $Path } else { "$SkillSlug-input.json" }
        $tpl = [ordered]@{}
        foreach ($item in $RequiredInputs) { $tpl[$item.Field] = '' }
        $tpl | ConvertTo-Json -Depth 4 | Set-Content -Path $outPath -Encoding UTF8
        Write-Output "Created template at $outPath"
    }
    'Validate' {
        if (-not $Path -or -not (Test-Path $Path)) { throw "Provide an existing JSON file via -Path." }
        $payload = Get-Content -Path $Path -Raw -Encoding UTF8 | ConvertFrom-Json
        $missing = @()
        $present = @()
        foreach ($item in $RequiredInputs) {
            $f = $item.Field
            $val = $payload.$f
            if ($null -eq $val -or [string]::IsNullOrWhiteSpace([string]$val)) { $missing += $f } else { $present += $f }
        }
        [PSCustomObject]@{ Skill = $SkillSlug; Ready = ($missing.Count -eq 0); Present = $present; Missing = $missing } | ConvertTo-Json -Depth 4
        if ($missing.Count -gt 0) { exit 2 }
    }
    'InstallLocal' {
        git clone $RepoUrl $TargetDir
    }
}
