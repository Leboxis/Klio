Pod::Spec.new do |s|
  s.name           = 'KlioCore'
  s.version        = '0.2.0'
  s.summary        = 'Local Expo module bridging Rust klio-core XCFramework to React Native'
  s.description    = 'Exposes KlioEngine JSON-RPC and localhost media/thumbnail proxy to React Native.'
  s.author         = 'Leboxis'
  s.homepage       = 'https://github.com/Leboxis/Klio'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { :git => '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  s.source_files = 'KlioCoreModule.swift', 'Generated/klio_core.swift'
  s.vendored_frameworks = 'Vendor/KlioCoreFFI.xcframework'

  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
    'SWIFT_COMPILATION_MODE' => 'wholemodule'
  }
end
