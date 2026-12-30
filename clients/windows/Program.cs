using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;
using System.Reflection;

namespace AllLink;

internal static class Program
{
    [STAThread]
    private static int Main(string[] args)
    {
        var smoke = args.Length == 1 && args[0] == "--smoke-test";
        var profile = smoke ? Directory.CreateTempSubdirectory("alllink-qa-").FullName :
            Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "AllLink");
        int status = smoke ? 1 : 0;
        ApplicationConfiguration.Initialize();
        using var form = new Form {
            Text = "AllLink · 我的家",
            Icon = Icon.ExtractAssociatedIcon(Environment.ProcessPath!),
            MinimumSize = new Size(420, 540),
            Size = new Size(1250, 850),
            StartPosition = FormStartPosition.CenterScreen
        };
        var browser = new WebView2 { Dock = DockStyle.Fill };
        form.Controls.Add(browser);
        using var timeout = new System.Windows.Forms.Timer { Interval = 45000 };
        if (smoke) {
            timeout.Tick += (_, _) => form.Close();
            timeout.Start();
        }
        form.Shown += async (_, _) => {
            try {
                var env = await CoreWebView2Environment.CreateAsync(null, Path.Combine(profile, "WebView2"));
                await browser.EnsureCoreWebView2Async(env);
                var web = browser.CoreWebView2;
                web.Settings.AreDevToolsEnabled = false;
                web.Settings.AreDefaultContextMenusEnabled = false;
                web.NewWindowRequested += (_, e) => e.Handled = true;
                const string page = "http://alllink.invalid/AllLink.html";
                web.NavigationStarting += (_, e) => e.Cancel = e.Uri != page;
                web.AddWebResourceRequestedFilter("http://alllink.invalid/*", CoreWebView2WebResourceContext.All);
                web.WebResourceRequested += (_, e) => {
                    if (e.Request.Uri != page) {
                        e.Response = env.CreateWebResourceResponse(null, 404, "Not Found", "");
                        return;
                    }
                    var html = Assembly.GetExecutingAssembly().GetManifestResourceStream("AllLink.html")!;
                    e.Response = env.CreateWebResourceResponse(html, 200, "OK",
                        "Content-Type: text/html; charset=utf-8\r\nCache-Control: no-store");
                };
                if (smoke) {
                    web.NavigationCompleted += async (_, e) => {
                        if (!e.IsSuccess || web.Source != page) { form.Close(); return; }
                        try {
                            using var probe = new StreamReader(Assembly.GetExecutingAssembly()
                                .GetManifestResourceStream("native-scene.js")!);
                            var result = await web.ExecuteScriptAsync(probe.ReadToEnd());
                            status = result == "\"PASS\"" ? 0 : 2;
                        } catch (Exception) {
                            status = 3;
                        } finally {
                            if (!form.IsDisposed) form.Close();
                        }
                    };
                }
                await web.AddScriptToExecuteOnDocumentCreatedAsync(GlassMotion.Bootstrap());
                web.Navigate(page);
            } catch (Exception e) {
                status = 4;
                if (!smoke) MessageBox.Show("无法启动，请检查 Microsoft Edge WebView2 运行时。\n" + e.Message, "AllLink");
                form.Close();
            }
        };
        Application.Run(form);
        if (smoke) {
            for (var i = 0; i < 20; i++) {
                try { Directory.Delete(profile, true); break; }
                catch (IOException) { Thread.Sleep(100); }
                catch (UnauthorizedAccessException) { break; }
            }
        }
        return status;
    }
}
