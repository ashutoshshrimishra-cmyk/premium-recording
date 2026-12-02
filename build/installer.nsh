# Extra NSIS rules for the assisted installer (electron-builder includes this file automatically).

# An existing per-user install (the one-click installer of earlier versions) is upgraded in place.
# The "who should this be installed for" page is skipped, so the installer cannot create a second,
# machine-wide copy next to it. A machine-wide install made by 1.7.2 to 1.8.0 keeps the page and
# its upgrade behaviour. $hasPerMachineInstallation is read from the registry by initMultiUser.
!macro customInstallMode
  !ifndef BUILD_UNINSTALLER
    ${if} $hasPerMachineInstallation != "1"
      StrCpy $isForceCurrentInstall "1"
    ${endIf}
  !endif
!macroend

# The wizard names the install folder "Premium Recording", the old one-click installer used
# "premium-recording". The stock check below the folder page appends the wizard name to any
# folder that lacks it, so an upgrade would move into ...\premium-recording\Premium Recording.
# When the folder is the registered install location it is used as it is.
!macro customPageAfterChangeDir
  !ifdef allowToChangeInstallationDirectory
    !undef MUI_PAGE_CUSTOMFUNCTION_PRE
    !define MUI_PAGE_CUSTOMFUNCTION_PRE keepInstalledFolderPre

    Function keepInstalledFolderPre
      ReadRegStr $0 SHELL_CONTEXT "${INSTALL_REGISTRY_KEY}" InstallLocation
      ${if} $0 != ""
      ${andIf} $0 == $INSTDIR
        Return
      ${endIf}
      Call instFilesPre
    FunctionEnd
  !endif
!macroend
