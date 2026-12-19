; Installer di Skyplan per Windows — Inno Setup 6.
; Compilare dopo "npx tauri build --no-bundle":  ISCC.exe installer\Skyplan.iss
#ifndef AppVersion
  #define AppVersion "1.6.2"
#endif
#define AppName "Skyplan"
#define AppExe "Skyplan.exe"
#define AppPublisher "Cesa028"
#define BuiltExe "..\src-tauri\target\release\skyplan.exe"

[Setup]
AppId={{8E2F4A61-3C7B-4D95-A1E8-6B0C2D9F7A43}
AppName={#AppName}
AppVersion={#AppVersion}
AppVerName={#AppName} {#AppVersion}
AppPublisher={#AppPublisher}
AppPublisherURL=https://github.com/Cesa028/skyplan
AppSupportURL=https://github.com/Cesa028/skyplan/issues
AppCopyright=© 2026 {#AppPublisher} — Licenza MIT
VersionInfoVersion={#AppVersion}
VersionInfoCompany={#AppPublisher}
VersionInfoDescription={#AppName} Setup
DefaultDirName={autopf}\{#AppName}
DisableProgramGroupPage=yes
PrivilegesRequired=lowest
PrivilegesRequiredOverridesAllowed=dialog
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
MinVersion=10.0
LicenseFile=license-page.txt
SetupIconFile=..\src-tauri\icons\icon.ico
UninstallDisplayIcon={app}\{#AppExe}
UninstallDisplayName={#AppName}
WizardStyle=modern
Compression=lzma2/ultra64
SolidCompression=yes
CloseApplications=yes
OutputDir=output
OutputBaseFilename=Skyplan-Setup-{#AppVersion}

[Languages]
Name: "italian"; MessagesFile: "compiler:Languages\Italian.isl"
Name: "english"; MessagesFile: "compiler:Default.isl"

[Tasks]
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; GroupDescription: "{cm:AdditionalIcons}"

[Files]
Source: "{#BuiltExe}"; DestDir: "{app}"; DestName: "{#AppExe}"; Flags: ignoreversion
Source: "..\LICENSE"; DestDir: "{app}"; DestName: "LICENSE.txt"; Flags: ignoreversion
Source: "..\THIRD-PARTY-NOTICES.md"; DestDir: "{app}"; Flags: ignoreversion

[Icons]
Name: "{autoprograms}\{#AppName}"; Filename: "{app}\{#AppExe}"; AppUserModelID: "com.cesa028.skyplan"
Name: "{autodesktop}\{#AppName}"; Filename: "{app}\{#AppExe}"; Tasks: desktopicon

[Run]
; Aggiorna la cache delle icone di Windows (barra delle applicazioni e menu Start mostrano subito l'icona nuova)
Filename: "{sys}\ie4uinit.exe"; Parameters: "-show"; Flags: runhidden waituntilterminated
Filename: "{app}\{#AppExe}"; Description: "{cm:LaunchProgram,{#AppName}}"; Flags: nowait postinstall skipifsilent
; Aggiornamento dall'app: installazione silenziosa con /RELAUNCH=1, poi riapre Skyplan
Filename: "{app}\{#AppExe}"; Flags: nowait; Check: Relaunch

[Code]
function Relaunch: Boolean;
begin
  Result := ExpandConstant('{param:RELAUNCH|0}') = '1';
end;

const
  WebView2Key = 'SOFTWARE\WOW6432Node\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}';

function WebView2Installed(): Boolean;
var
  Version: String;
begin
  Result := (RegQueryStringValue(HKLM, WebView2Key, 'pv', Version) or
             RegQueryStringValue(HKCU, 'Software\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}', 'pv', Version))
            and (Version <> '') and (Version <> '0.0.0.0');
end;

function InitializeSetup(): Boolean;
var
  ErrorCode: Integer;
begin
  Result := True;
  if not WebView2Installed() then
  begin
    if MsgBox('Skyplan usa Microsoft Edge WebView2, che su questo PC non risulta installato.' + #13#10 +
              'È gratuito e già presente in Windows 11. Vuoi aprire la pagina di download di Microsoft?' + #13#10#13#10 +
              'Puoi installare Skyplan comunque e aggiungere WebView2 dopo.', mbConfirmation, MB_YESNO) = IDYES then
      ShellExec('open', 'https://developer.microsoft.com/microsoft-edge/webview2/', '', '', SW_SHOWNORMAL, ewNoWait, ErrorCode);
  end;
end;

// Alla disinstallazione i dati (logbook, luoghi, promemoria) restano, a meno che l'utente non scelga di cancellarli.
procedure CurUninstallStepChanged(CurUninstallStep: TUninstallStep);
var
  ResultCode: Integer;
begin
  if (CurUninstallStep = usPostUninstall) and not UninstallSilent() then
    if MsgBox('Vuoi cancellare anche i dati di Skyplan da questo PC (logbook, luoghi, promemoria, impostazioni e accesso Google)?' + #13#10#13#10 +
              'Scegli No se pensi di reinstallare Skyplan. La copia su Google Drive non viene toccata.',
              mbConfirmation, MB_YESNO or MB_DEFBUTTON2) = IDYES then
    begin
      DelTree(ExpandConstant('{localappdata}\com.cesa028.skyplan'), True, True, True);
      DelTree(ExpandConstant('{userappdata}\com.cesa028.skyplan'), True, True, True);
      Exec(ExpandConstant('{sys}\cmdkey.exe'), '/delete:google-refresh-token.com.cesa028.skyplan', '', SW_HIDE, ewWaitUntilTerminated, ResultCode);
    end;
end;
