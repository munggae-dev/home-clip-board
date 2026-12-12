package main

import (
	"bytes"
	"database/sql"
	"encoding/json"
	"io"
	"mime"
	"mime/multipart"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"

	"github.com/google/uuid"
	"github.com/munggae-dev/home-clip-board/server/internal/model"
	"github.com/munggae-dev/home-clip-board/server/internal/store"
)

func TestAttachmentLifecycle(t *testing.T) {
	dir := t.TempDir()
	uploads := filepath.Join(dir, "uploads")
	st, err := store.Open(filepath.Join(dir, "board.db"), uploads)
	if err != nil {
		t.Fatal(err)
	}
	defer st.Close()
	app := newApp(st)
	const queue = "/api/queue"
	request := func(req *http.Request, want int) ([]byte, http.Header) {
		t.Helper()
		req.Host = "localhost"
		res, err := app.Test(req, -1)
		if err != nil {
			t.Fatal(err)
		}
		defer res.Body.Close()
		data, err := io.ReadAll(res.Body)
		if err != nil || res.StatusCode != want {
			t.Fatalf("%s %s: status %d, want %d, err %v", req.Method, req.URL.Path, res.StatusCode, want, err)
		}
		return data, res.Header
	}
	key := uuid.NewString()
	upload := func(name string, data []byte, want int) []byte {
		t.Helper()
		var body bytes.Buffer
		form := multipart.NewWriter(&body)
		part, err := form.CreateFormFile("file", name)
		if err != nil {
			t.Fatal(err)
		}
		if _, err := part.Write(data); err != nil {
			t.Fatal(err)
		}
		if err := form.Close(); err != nil {
			t.Fatal(err)
		}
		req := httptest.NewRequest("POST", queue+"/file", &body)
		req.Header.Set("Content-Type", form.FormDataContentType())
		req.Header.Set("Idempotency-Key", key)
		result, _ := request(req, want)
		return result
	}

	const name = "보드 자료.zip"
	data := bytes.Repeat([]byte{0x00, 0xfe}, 2_500_000)
	upload(name, append(data, 0), 413)
	var item model.QueueItem
	if err := json.Unmarshal(upload(name, data, 201), &item); err != nil {
		t.Fatal(err)
	}
	if item.ID == "" || item.Type != model.TypeFile || item.Filename != name || item.Size != int64(len(data)) {
		t.Fatalf("unexpected metadata: %+v", item)
	}
	upload(name, data, 200)
	upload("다른 이름.zip", data, 409)
	var list struct {
		Items []model.QueueItemMeta `json:"items"`
	}
	body, _ := request(httptest.NewRequest("GET", queue, nil), 200)
	if err := json.Unmarshal(body, &list); err != nil {
		t.Fatal(err)
	}
	if len(list.Items) != 1 || list.Items[0].ID != item.ID || list.Items[0].Type != model.TypeFile ||
		list.Items[0].Filename != name || list.Items[0].Size != item.Size || list.Items[0].ThumbURL != "" {
		t.Fatalf("unexpected attachment list: %+v", list.Items)
	}
	itemURL := queue + "/" + item.ID
	saved, headers := request(httptest.NewRequest("GET", itemURL+"/file", nil), 200)
	disposition, params, err := mime.ParseMediaType(headers.Get("Content-Disposition"))
	if err != nil || disposition != "attachment" || params["filename"] != name {
		t.Fatalf("unexpected Content-Disposition: %q", headers.Get("Content-Disposition"))
	}
	if headers.Get("Content-Type") != "application/octet-stream" || !bytes.Equal(saved, data) {
		t.Fatal("attachment download changed its type or content")
	}
	if headers.Get("X-Content-Type-Options") != "nosniff" || headers.Get("Cache-Control") != "no-store" {
		t.Fatal("attachment is missing API response headers")
	}
	request(httptest.NewRequest("DELETE", itemURL, nil), 204)
	request(httptest.NewRequest("GET", itemURL+"/file", nil), 404)
	upload(name, data, 410)
	if files, err := os.ReadDir(uploads); err != nil || len(files) != 0 {
		t.Fatalf("expected empty uploads after deletion: %v (%v)", files, err)
	}

	key = uuid.NewString()
	if err := json.Unmarshal(upload("C:\\docs\\빈\u202e파일.txt", nil, 201), &item); err != nil {
		t.Fatal(err)
	}
	if item.Filename != "빈파일.txt" || item.Size != 0 {
		t.Fatalf("unexpected empty file: %+v", item)
	}
	empty, _ := request(httptest.NewRequest("GET", queue+"/"+item.ID+"/file", nil), 200)
	if len(empty) != 0 {
		t.Fatal("expected an empty download")
	}
}

func TestAttachmentMigration(t *testing.T) {
	dir := t.TempDir()
	path := filepath.Join(dir, "legacy.db")
	db, err := sql.Open("sqlite", path)
	if err != nil {
		t.Fatal(err)
	}
	_, err = db.Exec(`
		CREATE TABLE queue_items (id TEXT PRIMARY KEY, type TEXT NOT NULL, content TEXT,
			file_path TEXT, mime TEXT, size INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL);
		INSERT INTO queue_items VALUES
			('t', 'text', 'hello', '', '', 5, '2026-01-01T00:00:00Z'),
			('i', 'image', '', 'photo.png', 'image/png', 9, '2026-01-02T00:00:00Z');
	`)
	db.Close()
	if err != nil {
		t.Fatal(err)
	}
	open := func() *store.Store {
		t.Helper()
		st, err := store.Open(path, filepath.Join(dir, "uploads"))
		if err != nil {
			t.Fatal(err)
		}
		return st
	}
	st := open()
	attachment, _, err := st.Insert(model.QueueItem{Type: model.TypeFile, Filename: "자료.zip"}, "", nil)
	st.Close()
	if err != nil {
		t.Fatal(err)
	}
	st = open()
	defer st.Close()
	list, err := st.List(10)
	if err != nil || len(list) != 3 {
		t.Fatalf("listing after migration: %+v (%v)", list, err)
	}
	if list[0].ID != attachment.ID || list[0].Filename != "자료.zip" ||
		list[1].ThumbURL != "/api/queue/i/file" || list[2].Preview != "hello" {
		t.Fatalf("queue changed during migration or restart: %+v", list)
	}
}
