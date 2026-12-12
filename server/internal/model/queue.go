package model

import "time"

const (
	TypeText  = "text"
	TypeImage = "image"
	TypeFile  = "file"
)

type QueueItem struct {
	ID        string    `json:"id"`
	Type      string    `json:"type"`
	Content   string    `json:"content,omitempty"`
	FilePath  string    `json:"-"`
	Filename  string    `json:"filename,omitempty"`
	Mime      string    `json:"mime,omitempty"`
	Size      int64     `json:"size"`
	CreatedAt time.Time `json:"created_at"`
}

type QueueItemMeta struct {
	ID        string    `json:"id"`
	Type      string    `json:"type"`
	Preview   string    `json:"preview,omitempty"`
	Filename  string    `json:"filename,omitempty"`
	Mime      string    `json:"mime,omitempty"`
	Size      int64     `json:"size"`
	CreatedAt time.Time `json:"created_at"`
	ThumbURL  string    `json:"thumb_url,omitempty"`
}

type CreateTextRequest struct {
	Content string `json:"content"`
}
