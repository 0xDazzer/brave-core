// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

import { Command, Option, type OptionValues } from 'commander'
import config from './config.ts'
import {
  createBuildConfigArgument,
  collect,
  parseBoolean,
} from './commandsUtils.ts'

// Groups of arguments and options shared by the build commands, applied with
// command.apply(). Each one is generic over the three type parameters commander
// uses, so what it adds accumulates on the caller's command type instead of
// widening it. Declaring the command as `Command<any[], any, any>` looks
// simpler but erases the argument and option types, so avoid it.
//
// A group that feeds the global config registers a preAction hook, which
// commander runs before the action handler of the command or of any of its
// subcommands, closest command last.

type OptionsOf<T> =
  T extends Command<unknown[], infer Options, OptionValues> ? Options : never

export function addBuildConfigArgument<
  Args extends any[],
  Opts extends OptionValues,
  GlobalOpts extends OptionValues,
>(command: Command<Args, Opts, GlobalOpts>) {
  const index = command.registeredArguments.length
  return command
    .addArgument(createBuildConfigArgument())
    .hook('preAction', (thisCommand) => {
      // The argument is the one added above, so its parsed value is a string
      // unless it was omitted.
      const buildConfig = thisCommand.processedArgs[index] as string | undefined
      if (buildConfig) {
        config.buildConfig = buildConfig
      }
    })
}

export function addBuildDirectoryOption<
  Args extends any[],
  Opts extends OptionValues,
  GlobalOpts extends OptionValues,
>(command: Command<Args, Opts, GlobalOpts>) {
  return command
    .option('-C <build_dir>', 'build directory, relative to out/ or absolute')
    .hook('preAction', (thisCommand) => {
      config.applyBuildDirectoryOption(thisCommand.opts())
    })
}

export function addTargetConfigOptions<
  Args extends any[],
  Opts extends OptionValues,
  GlobalOpts extends OptionValues,
>(command: Command<Args, Opts, GlobalOpts>) {
  return command
    .addOption(
      new Option('--target_os <target_os>', 'target OS type').choices([
        'host_os',
        'android',
        'ios',
        'linux',
        'mac',
        'macos',
        'win',
        'windows',
      ]),
    )
    .addOption(
      new Option(
        '--target_cpu, --target_arch <target_cpu>',
        'target architecture',
      ).choices(['host_cpu', 'arm', 'arm64', 'ia32', 'x64', 'x86']),
    )
    .addOption(
      new Option(
        '--target_environment <target_environment>',
        'target environment',
      ).choices(['device', 'catalyst', 'simulator']),
    )
}

export function addUserGnArgsOptions<
  Args extends any[],
  Opts extends OptionValues,
  GlobalOpts extends OptionValues,
>(command: Command<Args, Opts, GlobalOpts>) {
  return command.option(
    '--gn <arg>',
    'Additional gn args, in the form <key>:<value>',
    collect,
  )
}

export function addGnArgsOptions<
  Args extends any[],
  Opts extends OptionValues,
  GlobalOpts extends OptionValues,
>(command: Command<Args, Opts, GlobalOpts>) {
  return (
    addUserGnArgsOptions(command)
      .addOption(
        new Option(
          '--channel <target_channel>',
          'target channel to build',
        ).choices(['beta', 'dev', 'nightly', 'release']),
      )
      .option(
        '--android_aab_to_apk',
        'applies an aab to apk conversion to the output aab',
      )
      .option(
        '--android_override_version_name <android_override_version_name>',
        'Android version number',
      )
      .option('--build_omaha', 'build omaha stub/standalone installer')
      .option(
        '--build_sparkle',
        'Build the Sparkle macOS update framework from source',
      )
      .option('--use_clang_coverage', 'enable coverage for brave source code')
      .option('--is_asan', 'is asan enabled')
      .option('--is_ubsan', 'is ubsan enabled')
      .option(
        '--last_chrome_installer <last_chrome_installer>',
        'folder contains previous version uncompressed chrome.7z pack file. This folder should be in out dir.',
      )
      .option(
        '--mac_installer_signing_identifier <id>',
        'The identifier to use for signing installers',
      )
      .option(
        '--mac_signing_identifier <id>',
        'The identifier to use for signing',
      )
      .option(
        '--mac_signing_keychain <keychain>',
        'The identifier to use for signing',
      )
      .option('--notarize', 'notarize targets that support it with Apple')
      .option('--skip_signing', 'skip signing binaries')
      .option('--tag_ap <ap>', 'ap for stub/standalone installer')
      .option(
        '--tag_installdataindex <index>',
        'installdataindex for stub/standalone installer',
      )
      // TODO(https://github.com/brave/brave-browser/issues/51200)
      // Cleanup target_android_base once cr144 reaches stable channel
      .option(
        '--target_android_base <target_android_base>',
        'Deprecated. Target Android SDK level for apk or aab (classic, modern, mono)',
      )
      .option(
        '--target_android_output_format <target_android_output_format>',
        'target Android output format (apk, aab)',
      )
      .addOption(
        new Option('--use_remoteexec [arg]', 'whether to use RBE for building')
          .choices(['true', 'false'])
          .argParser(parseBoolean),
      )
      .option('--universal', 'build a universal binary distribution')
      .option(
        '--pkcs11_provider, --pkcs11-provider <provider_config_file>',
        'PKCS11 provider configuration file path',
      )
      .option('--pkcs11_alias, --pkcs11-alias <alias>', 'PKCS11 key alias')
  )
}

export function addGnGenOptions<
  Args extends any[],
  Opts extends OptionValues,
  GlobalOpts extends OptionValues,
>(command: Command<Args, Opts, GlobalOpts>) {
  return command
    .option('--force_gn_gen', 'always run gn gen')
    .option(
      '--xcode_gen <target>',
      'Generate an Xcode workspace ("ios" or a list of semi-colon separated label patterns, run `gn help label_pattern` for more info.',
    )
}

export function addUserNinjaOptions<
  Args extends any[],
  Opts extends OptionValues,
  GlobalOpts extends OptionValues,
>(command: Command<Args, Opts, GlobalOpts>) {
  return command.option(
    '--ninja <opt>',
    'Additional Ninja command-line options, in the form <key>:<value>',
    collect,
  )
}

export function addNinjaOptions<
  Args extends any[],
  Opts extends OptionValues,
  GlobalOpts extends OptionValues,
>(command: Command<Args, Opts, GlobalOpts>) {
  return addUserNinjaOptions(command)
    .option('--ignore_compile_failure', 'Keep compiling regardless of error')
    .option('--offline', 'use offline mode for RBE')
    .option(
      '--prepare_only',
      'Do not build targets, but prepare everything (build redirect_cc, update branding, etc.)',
    )
    .option(
      '--target <target>',
      'Comma-separated list of targets to build, instead of the default browser target',
    )
}

export type BuildDirectoryOption = OptionsOf<
  ReturnType<typeof addBuildDirectoryOption<[], {}, {}>>
>

export type TargetConfigOptions = OptionsOf<
  ReturnType<typeof addTargetConfigOptions<[], {}, {}>>
>

export type UserGnArgsOptions = OptionsOf<
  ReturnType<typeof addUserGnArgsOptions<[], {}, {}>>
>

export type GnArgsOptions = OptionsOf<
  ReturnType<typeof addGnArgsOptions<[], {}, {}>>
>

export type GnGenOptions = OptionsOf<
  ReturnType<typeof addGnGenOptions<[], {}, {}>>
>

export type UserNinjaOptions = OptionsOf<
  ReturnType<typeof addUserNinjaOptions<[], {}, {}>>
>

export type NinjaOptions = OptionsOf<
  ReturnType<typeof addNinjaOptions<[], {}, {}>>
>
