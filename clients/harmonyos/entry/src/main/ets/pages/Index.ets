import webview from '@ohos.web.webview';

@Entry
@Component
struct Index {
  private controller: webview.WebviewController = new webview.WebviewController();

  build() {
    Column() {
      Web({ src: $rawfile('AllLink.html'), controller: this.controller })
        .javaScriptAccess(true)
        .domStorageAccess(true)
        .fileAccess(false)
        .mixedMode(MixedMode.All)
        .onLoadIntercept((event: OnLoadInterceptEvent): boolean => {
          const request: WebResourceRequest = event.data;
          const url: string = request.getRequestUrl().toLowerCase();
          return request.isMainFrame() && (url.startsWith('http:') || url.startsWith('https:'));
        })
        .width('100%')
        .height('100%')
    }
    .width('100%')
    .height('100%')
  }
}
