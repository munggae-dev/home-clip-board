package main

import (
	"database/sql"
	"encoding/json"
	"net/http/httptest"
	"net/url"
	"path/filepath"
	"slices"
	"strings"
	"testing"

	"github.com/munggae-dev/home-clip-board/server/internal/model"
	"github.com/munggae-dev/home-clip-board/server/internal/store"
)

func TestQueueFiltersAndPagination(t *testing.T) {
	dir := t.TempDir()
	path := filepath.Join(dir, "board.db")
	st, err := store.Open(path, filepath.Join(dir, "uploads"))
	if err != nil {
		t.Fatal(err)
	}
	defer st.Close()
	app := newApp(st)

	// Tied timestamps exercise the id tiebreaker across pages.
	db, err := sql.Open("sqlite", path)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	_, err = db.Exec(`
		INSERT INTO queue_items (id, type, content, filename, mime, created_at) VALUES
		  ('a', 'text', ?, '', '', '2026-06-01T00:00:00Z'),
		  ('b', 'file', '', '보고서_100%.PDF', 'application/octet-stream', '2026-06-02T00:00:00Z'),
		  ('c', 'file', '', '보고서 1000.pdf', 'application/octet-stream', '2026-06-02T00:00:00Z'),
		  ('d', 'image', '', '', 'image/png', '2026-06-03T00:00:00Z'),
		  ('e', 'text', '새 글', '', '', '2026-06-04T00:00:00Z')`,
		strings.Repeat("가", 90)+"보고서 Pdf")
	if err != nil {
		t.Fatal(err)
	}

	for _, tc := range []struct {
		name, params, query string
		total               int
		ids                 []string
	}{
		{"default", "", "", 5, []string{"e", "d", "c", "b", "a"}},
		{"negative offset", "limit=2&offset=-1", "", 5, []string{"e", "d"}},
		{"before limit", "limit=1", " 보고서 ", 3, []string{"c"}},
		{"second page", "limit=1&offset=1", "보고서", 3, []string{"b"}},
		{"past end", "offset=3", "보고서", 3, []string{}},
		{"file extension", "type=file", "pDf", 2, []string{"c", "b"}},
		{"full text beyond preview", "type=text&limit=1", "보고서 PDF", 1, []string{"a"}},
		{"literal underscore", "", "_", 1, []string{"b"}},
		{"literal percent", "", "%", 1, []string{"b"}},
		{"image", "type=image", "  ", 1, []string{"d"}},
		{"no mime search", "type=image", "png", 0, []string{}},
		{"no match", "", "없는 단어", 0, []string{}},
	} {
		t.Run(tc.name, func(t *testing.T) {
			req := httptest.NewRequest("GET", "/api/queue?"+tc.params+"&q="+url.QueryEscape(tc.query), nil)
			req.Host = "localhost"
			res, err := app.Test(req)
			if err != nil {
				t.Fatal(err)
			}
			defer res.Body.Close()
			var page struct {
				Items []model.QueueItemMeta `json:"items"`
				Total int                   `json:"total"`
			}
			if err := json.NewDecoder(res.Body).Decode(&page); err != nil {
				t.Fatal(err)
			}
			var ids []string
			for _, item := range page.Items {
				ids = append(ids, item.ID)
			}
			if res.StatusCode != 200 || page.Items == nil || page.Total != tc.total || !slices.Equal(ids, tc.ids) {
				t.Fatalf("status %d, total %d, items %+v", res.StatusCode, page.Total, page.Items)
			}
		})
	}

	req := httptest.NewRequest("GET", "/api/queue?type=other", nil)
	req.Host = "localhost"
	res, err := app.Test(req)
	if err != nil {
		t.Fatal(err)
	}
	res.Body.Close()
	if res.StatusCode != 400 {
		t.Fatalf("invalid type returned %d", res.StatusCode)
	}
}
