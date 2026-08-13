// Copyright (c) 2026 The Brave Authors. All rights reserved.
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this file,
// You can obtain one at https://mozilla.org/MPL/2.0/.

#include "brave/browser/ui/views/toolbar/screenshot_preview_dialog.h"

#include <memory>
#include <utility>

#include "base/functional/callback.h"
#include "base/functional/callback_helpers.h"
#include "base/scoped_observation.h"
#include "base/task/single_thread_task_runner.h"
#include "brave/grit/brave_generated_resources.h"
#include "chrome/browser/platform_util.h"
#include "third_party/skia/include/core/SkBitmap.h"
#include "ui/base/l10n/l10n_util.h"
#include "ui/base/models/image_model.h"
#include "ui/base/mojom/ui_base_types.mojom-shared.h"
#include "ui/gfx/codec/png_codec.h"
#include "ui/gfx/geometry/size.h"
#include "ui/gfx/image/image_skia.h"
#include "ui/views/controls/image_view.h"
#include "ui/views/controls/scroll_view.h"
#include "ui/views/view.h"
#include "ui/views/widget/widget.h"
#include "ui/views/widget/widget_observer.h"
#include "ui/views/window/dialog_delegate.h"

namespace screenshot {

namespace {

// The preview always renders at this width, scaled to fit; only the height
// varies with the capture's aspect ratio, capped below and scrolling past
// that cap. Sized to fit comfortably on a small laptop display (e.g.
// 1280x800/1366x768) alongside the OS chrome and the dialog's title/button
// rows.
constexpr int kPreviewWidth = 800;
constexpr int kPreviewMaxHeight = 500;

// Used when the PNG fails to decode, so the dialog still has a sane size.
constexpr int kPreviewFallbackHeight = 200;

std::unique_ptr<views::View> CreatePreviewScrollView(
    const std::vector<uint8_t>& png) {
  auto scroll_view = std::make_unique<views::ScrollView>();
  // Bounding the height (rather than leaving it unbounded) is also what makes
  // ScrollView actually size `contents_` for scrolling, not just clamp the
  // *reported* preferred size, so scrolling stops working without this.
  scroll_view->ClipHeightTo(0, kPreviewMaxHeight);
  // The image is always scaled to the viewport's width, so there's never
  // horizontal overflow to scroll.
  scroll_view->SetHorizontalScrollBarMode(
      views::ScrollView::ScrollBarMode::kDisabled);

  auto* image_view =
      scroll_view->SetContents(std::make_unique<views::ImageView>());
  SkBitmap bitmap = gfx::PNGCodec::Decode(png);
  if (!bitmap.drawsNothing() && bitmap.width() > 0) {
    gfx::ImageSkia image = gfx::ImageSkia::CreateFrom1xBitmap(bitmap);
    image_view->SetImage(ui::ImageModel::FromImageSkia(image));
    // Scale to exactly fill kPreviewWidth, preserving aspect ratio; height
    // follows and may exceed kPreviewMaxHeight, in which case it scrolls.
    int scaled_height = image.height() * kPreviewWidth / image.width();
    image_view->SetImageSize(gfx::Size(kPreviewWidth, scaled_height));
  } else {
    image_view->SetImageSize(gfx::Size(kPreviewWidth, kPreviewFallbackHeight));
  }
  return scroll_view;
}

// Configures a window-modal dialog that previews a captured screenshot and
// asks the user to confirm before saving. Kept as a thin delegate over a
// separately-built contents view, per this repo's UI/Views guidance against
// DialogDelegateView (docs/best-practices/ui-views.md, UV-005).
class ScreenshotPreviewDialogDelegate : public views::DialogDelegate {
 public:
  ScreenshotPreviewDialogDelegate(std::vector<uint8_t> png,
                                  base::OnceClosure on_download,
                                  base::OnceClosure on_cancel) {
    SetModalType(ui::mojom::ModalType::kWindow);
    SetTitle(
        l10n_util::GetStringUTF16(IDS_BRAVE_SCREENSHOT_PREVIEW_DIALOG_TITLE));
    // Only the Download action is a button; dismissal happens via the frame's
    // close (X) control or Esc, both routed to `on_cancel` below.
    SetButtons(static_cast<int>(ui::mojom::DialogButton::kOk));
    SetButtonLabel(ui::mojom::DialogButton::kOk,
                   l10n_util::GetStringUTF16(
                       IDS_BRAVE_SCREENSHOT_PREVIEW_DIALOG_DOWNLOAD_BUTTON));
    SetShowCloseButton(true);

    // Esc and the close (X) control both mean "don't save"; split the single
    // on_cancel closure so exactly one of the two slots that can fire
    // delivers it, never both. SetCancelCallback is kept as a defensive
    // no-op path since there's no Cancel button to invoke it.
    auto split_cancel = base::SplitOnceCallback(std::move(on_cancel));
    SetAcceptCallback(std::move(on_download));
    SetCancelCallback(std::move(split_cancel.first));
    SetCloseCallback(std::move(split_cancel.second));

    SetContentsView(CreatePreviewScrollView(png));
  }
};

// Unlike DialogDelegateView, a plain DialogDelegate isn't part of the widget's
// view hierarchy, so nothing frees it once the dialog closes. This observer
// takes ownership of the delegate and frees it once its widget is gone.
class DelegateCleaner : public views::WidgetObserver {
 public:
  DelegateCleaner(std::unique_ptr<ScreenshotPreviewDialogDelegate> delegate,
                  views::Widget* widget)
      : delegate_(std::move(delegate)) {
    observation_.Observe(widget);
  }

 private:
  void OnWidgetDestroyed(views::Widget* widget) override {
    observation_.Reset();
    // Post rather than free `delegate_` here: Widget::HandleWidgetDestroyed()
    // still runs DeleteDelegate() on it right after this observer call
    // returns.
    base::SingleThreadTaskRunner::GetCurrentDefault()->DeleteSoon(FROM_HERE,
                                                                  this);
  }

  std::unique_ptr<ScreenshotPreviewDialogDelegate> delegate_;
  base::ScopedObservation<views::Widget, views::WidgetObserver> observation_{
      this};
};

}  // namespace

void ShowScreenshotPreviewDialog(gfx::NativeWindow parent,
                                 std::vector<uint8_t> png,
                                 base::OnceClosure on_download,
                                 base::OnceClosure on_cancel) {
  auto delegate = std::make_unique<ScreenshotPreviewDialogDelegate>(
      std::move(png), std::move(on_download), std::move(on_cancel));
  // Pass the parent as a NativeView (not as the `context` NativeWindow):
  // DialogDelegate::CanSupportCustomFrame() requires a non-null parent view on
  // Linux to use the Views-drawn (non-native) frame, and it's that custom
  // frame which suppresses the native title bar.
  views::Widget* widget = views::DialogDelegate::CreateDialogWidget(
      delegate.get(), gfx::NativeWindow(),
      platform_util::GetViewForWindow(parent));
  new DelegateCleaner(std::move(delegate), widget);
  widget->Show();
}

}  // namespace screenshot
