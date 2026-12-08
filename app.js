/* Clip Desk site script. No key, secret or token is in this file or ever reaches this site:
   the pages ask the Clip Desk program on the owner's own computer (127.0.0.1) to do the work. */
var ClipDesk = (function () {
  "use strict";
  var LOCAL = "http://127.0.0.1:8917";
  var LEVELS = { PUBLIC_TO_EVERYONE: "Everyone", MUTUAL_FOLLOW_FRIENDS: "Friends", FOLLOWER_OF_CREATOR: "Followers", SELF_ONLY: "Only me" };
  function $(id) { return document.getElementById(id); }
  function el(tag, text, cls) { var e = document.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; return e; }
  function api(path, body) {
    var o = { method: body === undefined ? "GET" : "POST", headers: {} };
    if (body !== undefined) { o.headers["Content-Type"] = "application/json"; o.body = JSON.stringify(body); }
    return fetch(LOCAL + path, o).then(function (r) {
      return r.json().then(function (d) {
        if (!r.ok) { var e = new Error(d.message || "Something went wrong."); e.code = d.error; throw e; }
        return d;
      });
    }, function () { var e = new Error("Clip Desk is not running on this computer."); e.code = "offline"; throw e; });
  }
  function owner() { try { return localStorage.getItem("clipdesk_owner") === "1"; } catch (e) { return false; } }
  function setOwner(on) { try { on ? localStorage.setItem("clipdesk_owner", "1") : localStorage.removeItem("clipdesk_owner"); } catch (e) {} }

  function home() {
    var btn = $("login"), state = $("state");
    btn.addEventListener("click", function (ev) {
      if (btn.getAttribute("href") === "app.html") return;
      ev.preventDefault();
      state.textContent = "Opening TikTok's sign-in page.";
      api("/api/login-url").then(function (d) { location.href = d.url; }, function (e) {
        state.textContent = e.code === "offline" ? "Sign-in opens when the app is running on the owner's computer." : e.message;
      });
    });
    if (owner()) api("/api/status").then(function (s) {
      if (s.connected) { btn.textContent = "Open Clip Desk"; btn.setAttribute("href", "app.html"); state.textContent = "Connected as " + (s.display_name || "your TikTok account") + "."; }
    }, function () {});
  }

  function callback() {
    var q = new URLSearchParams(location.search), msg = $("msg");
    var code = q.get("code"), st = q.get("state"), err = q.get("error");
    history.replaceState(null, "", "callback.html");             // keep the one-time code out of the address bar and history
    if (err || !code) { msg.textContent = "TikTok did not connect the account" + (err ? " (" + err + ")." : "."); var a = $("go"); a.textContent = "Back to the start"; a.href = "index.html"; a.hidden = false; return; }
    api("/api/callback", { code: code, state: st }).then(function (d) {
      setOwner(true);
      msg.textContent = "Connected as " + (d.display_name || "your TikTok account") + ".";
      $("go").hidden = false;
      setTimeout(function () { location.replace("app.html"); }, 2500);
    }, function (e) { msg.textContent = e.message; var a = $("go"); a.textContent = "Back to the start"; a.href = "index.html"; a.hidden = false; });
  }

  function app() {
    var me = null, list = [], key = "", busy = false;
    function ready() {
      var ok = !busy && me && $("clip").value;
      var tooLong = me && me.max_seconds && $("preview").duration && $("preview").duration > me.max_seconds;
      var brandOk = !$("disclose").checked || $("own").checked || $("paid").checked;
      $("post").disabled = !(ok && $("privacy").value && brandOk && !tooLong);
      $("draft").disabled = !ok;
      $("brand").hidden = !$("disclose").checked;
      var paid = $("disclose").checked && $("paid").checked, only = $("privacy").querySelector('option[value="SELF_ONLY"]');
      if (only) only.disabled = paid;
      $("paid").disabled = $("privacy").value === "SELF_ONLY";
      $("brandnote").textContent = !$("disclose").checked ? "" : !brandOk ? "Choose at least one to post." :
        $("paid").disabled ? "Branded content cannot be posted as Only me. Choose another audience to use it." :
        paid ? "Your video will be labeled \"Paid partnership\". Branded content visibility cannot be set to private." :
        "Your video will be labeled \"Promotional content\".";
      var c = $("consent"); c.textContent = "By posting, you agree to TikTok's ";
      function link(t, u) { var a = el("a", t); a.href = u; a.target = "_blank"; a.rel = "noopener"; c.appendChild(a); }
      if (paid) { link("Branded Content Policy", "https://www.tiktok.com/legal/page/global/bc-policy/en"); c.appendChild(document.createTextNode(" and ")); }
      link("Music Usage Confirmation", "https://www.tiktok.com/legal/page/global/music-usage-confirmation/en"); c.appendChild(document.createTextNode("."));
      if (tooLong) $("result").textContent = "This video is longer than this account can post (" + me.max_seconds + " seconds).";
    }
    function pick() {
      var c = list.filter(function (x) { return x.id === $("clip").value; })[0];
      $("title").value = c ? c.caption : "";
      if (c) $("preview").src = LOCAL + "/api/clip/" + c.id + "/video?k=" + encodeURIComponent(key); else $("preview").removeAttribute("src");
      $("result").textContent = "";
      ready();
    }
    function showVideos() {
      var box = $("videos"); box.textContent = "Loading.";
      api("/api/videos").then(function (d) {
        box.textContent = ""; box.className = "";
        if (!d.videos.length) { box.textContent = "No public videos on this account yet."; box.className = "dim"; return; }
        d.videos.forEach(function (v) {
          var row = el("div", null, "vid"), img = el("img"), t = el("div");
          img.alt = ""; if (v.cover_image_url) img.src = v.cover_image_url;
          t.appendChild(el("b", v.title || v.video_description || "(no caption)"));
          var n = function (x) { return (x || 0).toLocaleString(); };
          t.appendChild(el("div", n(v.view_count) + " views · " + n(v.like_count) + " likes · " + n(v.comment_count) + " comments · " + n(v.share_count) + " shares"));
          var meta = el("div", v.create_time ? new Date(v.create_time * 1000).toLocaleString() + "  " : "", "dim");
          if (v.share_url) { var a = el("a", "Open on TikTok"); a.href = v.share_url; a.target = "_blank"; a.rel = "noopener"; meta.appendChild(a); }
          t.appendChild(meta); row.appendChild(img); row.appendChild(t); box.appendChild(row);
        });
      }, function (e) { box.textContent = e.message; box.className = "dim"; });
    }
    function watch(id, tries) {
      api("/api/post-status?publish_id=" + encodeURIComponent(id)).then(function (s) {
        var r = $("result");
        if (s.status === "PUBLISH_COMPLETE") { r.textContent = "Posted. It is on your TikTok profile now."; showVideos(); }
        else if (s.status === "SEND_TO_USER_INBOX") r.textContent = "Sent. It is in your TikTok inbox: open the TikTok app to finish and post it.";
        else if (s.status === "FAILED") r.textContent = "TikTok could not post it (" + (s.fail_reason || "no reason given") + ").";
        else if (tries > 0) { r.textContent = "TikTok is processing the video. This can take a few minutes."; setTimeout(function () { watch(id, tries - 1); }, 5000); return; }
        else r.textContent = "TikTok is still processing it. Check your profile in a few minutes.";
        busy = false; ready();
      }, function (e) { $("result").textContent = e.message; busy = false; ready(); });
    }
    function send(mode) {
      busy = true; ready();
      $("result").textContent = "Uploading the video to TikTok.";
      api("/api/post", { consent: true, mode: mode, clip_id: $("clip").value, title: $("title").value, privacy_level: $("privacy").value || null,
        allow_comment: $("comment").checked, allow_duet: $("duet").checked, allow_stitch: $("stitch").checked,
        disclose: $("disclose").checked, brand_organic: $("disclose").checked && $("own").checked, brand_content: $("disclose").checked && $("paid").checked })
        .then(function (d) { watch(d.publish_id, 60); }, function (e) { $("result").textContent = e.message; busy = false; ready(); });
    }
    function signedOut(text) {
      var w = $("who"); w.textContent = "";
      w.appendChild(el("span", text, "dim"));
      var a = el("a", "Go to the start", "btn"); a.href = "index.html"; w.appendChild(a);
      $("main").hidden = true;
    }
    ["clip"].forEach(function (i) { $(i).addEventListener("change", pick); });
    ["privacy", "comment", "duet", "stitch", "disclose", "own", "paid"].forEach(function (i) { $(i).addEventListener("change", ready); });
    $("preview").addEventListener("loadedmetadata", ready);
    $("post").addEventListener("click", function () { send("direct"); });
    $("draft").addEventListener("click", function () { send("draft"); });
    $("reload").addEventListener("click", showVideos);
    api("/api/status").then(function (s) {
      if (!s.connected) return signedOut("No TikTok account is connected.");
      var w = $("who"); w.textContent = "";
      if (s.avatar_url) { var img = el("img"); img.alt = ""; img.src = s.avatar_url; w.appendChild(img); }
      w.appendChild(el("span", "Connected as " + (s.display_name || "your TikTok account")));
      var out = el("button", "Disconnect", "btn ghost");
      out.addEventListener("click", function () { api("/api/disconnect", {}).then(function () { setOwner(false); signedOut("Disconnected. Clip Desk can no longer post to that account."); }, function (e) { $("result").textContent = e.message; }); });
      w.appendChild(out);
      $("main").hidden = false;
      api("/api/creator").then(function (c) {
        me = c;
        $("postingto").textContent = "Posting to: " + (c.nickname || "") + (c.username ? " (@" + c.username + ")" : "");
        c.privacy_level_options.forEach(function (p) { var o = el("option", LEVELS[p] || p); o.value = p; $("privacy").appendChild(o); });
        [["comment", c.comment_disabled], ["duet", c.duet_disabled], ["stitch", c.stitch_disabled]].forEach(function (x) {
          $(x[0]).disabled = x[1]; if (x[1]) { $(x[0]).parentNode.className = "row off"; $(x[0]).parentNode.title = "Turned off in this account's TikTok settings"; }
        });
        ready();
      }, function (e) { $("postingto").textContent = "This account cannot post right now. Try again later. (" + e.message + ")"; });
      api("/api/clips").then(function (d) {
        list = d.clips; key = d.preview_key;
        if (!list.length) { var o = el("option", "No finished clips are waiting"); o.value = ""; $("clip").appendChild(o); }
        list.forEach(function (c) { var o = el("option", c.name + (c.seconds ? "  (" + Math.round(c.seconds) + " s)" : "")); o.value = c.id; $("clip").appendChild(o); });
        pick();
      }, function (e) { $("result").textContent = e.message; });
      showVideos();
    }, function (e) { signedOut(e.message); });
  }
  return { home: home, callback: callback, app: app };
})();
