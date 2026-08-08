// Copyright (c) 2017 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

// Check environment before doing anything.
import '../lib/checkEnvironment.js'

import { Command } from 'commander'
import {
  addBuildDirectoryOption,
  addTargetConfigOptions,
  addUserGnArgsOptions,
  addUserNinjaOptions,
} from '../lib/buildOptions.ts'
import buildChromiumRelease from '../lib/buildChromiumRelease.ts'

new Command()
  .description(
    'Produces a chromium release build for performance testing.\n'
      + 'Uses the same /src directory; all brave patches are reverted.\n'
      + 'The default build_dir is `chromium_Release(_target_arch)`.\n'
      + 'Intended for use on CI, use locally with care.',
  )
  .apply(addBuildDirectoryOption)
  .apply(addTargetConfigOptions)
  .apply(addUserGnArgsOptions)
  .apply(addUserNinjaOptions)
  .option('--force', 'Ignore a warning about non-CI build')
  .action(buildChromiumRelease)
  .parseAsync()
