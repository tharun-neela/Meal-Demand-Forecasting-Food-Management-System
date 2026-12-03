"use client";

import React, { useState, useEffect, useMemo, useCallback } from "react";
import Image from "next/image";
import styles from "./managerFeedback.module.css";
import {
  StudentFeedback,
  MealType,
  FeedbackStatus,
  FEEDBACK_STORAGE_KEY,
  INITIAL_MOCK_FEEDBACKS,
  fetchFeedbacksFromDb,
  updateFeedbackInDb,
} from "../../mess-admin/feedback/feedbackData";
import { useRealtimeSync } from "../../../lib/realtimeSync";

export default function MessManagerFeedbackPage() {
  const [feedbacks, setFeedbacks] = useState<StudentFeedback[]>([]);
  const [managerHallId, setManagerHallId] = useState("BH-01-M-1");
  const [managerHallName, setManagerHallName] = useState("BH-01 Mess");
  const [managerName, setManagerName] = useState("Mr. Ramesh Verma");

  // Filter & Search states
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedMeal, setSelectedMeal] = useState<string>("all");
  const [selectedRating, setSelectedRating] = useState<string>("all");
  const [selectedStatus, setSelectedStatus] = useState<string>("all");
  const [selectedHallFilter, setSelectedHallFilter] = useState<string>("my-hall");

  // Reply Modal states
  const [replyTargetFeedback, setReplyTargetFeedback] = useState<StudentFeedback | null>(null);
  const [replyText, setReplyText] = useState("");
  const [replyStatus, setReplyStatus] = useState<FeedbackStatus>("resolved");
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string | null>(null);

  const refreshManagerFeedbacks = useCallback(async () => {
    try {
      const dbList = await fetchFeedbacksFromDb();
      setFeedbacks(dbList);
      try {
        localStorage.setItem(FEEDBACK_STORAGE_KEY, JSON.stringify(dbList));
      } catch {
        // ignore storage quota errors
      }
    } catch {
      try {
        const raw = localStorage.getItem(FEEDBACK_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            setFeedbacks(parsed);
            return;
          }
        }
      } catch {
        // fallback below
      }
      setFeedbacks(INITIAL_MOCK_FEEDBACKS);
    }
  }, []);

  useRealtimeSync(["feedbacks", "students"], () => {
    void refreshManagerFeedbacks();
  });

  // Load manager identity & feedbacks on mount
  useEffect(() => {
    let active = true;
    const init = async () => {
      await Promise.resolve();
      if (!active) return;
      try {
        const storedName = localStorage.getItem("lpu_user_name");
        const storedHall = localStorage.getItem("lpu_user_hall_id");
        const storedHallName = localStorage.getItem("lpu_user_hall_name");

        if (storedName) setManagerName(storedName);
        if (storedHall) {
          setManagerHallId(storedHall);
          if (storedHallName) {
            setManagerHallName(storedHallName);
          } else {
            const match = storedHall.match(/(bh|gh)-?0*(\d+)/i);
            if (match) {
              setManagerHallName(
                `${match[1].toUpperCase()}-${String(Number(match[2])).padStart(2, "0")} Mess`
              );
            }
          }
        }
      } catch {
        // ignore
      }
      await refreshManagerFeedbacks();
    };
    void init();
    return () => {
      active = false;
    };
  }, [refreshManagerFeedbacks]);

  // Save back to localStorage
  const saveFeedbacks = useCallback((updated: StudentFeedback[]) => {
    setFeedbacks(updated);
    try {
      localStorage.setItem(FEEDBACK_STORAGE_KEY, JSON.stringify(updated));
      window.dispatchEvent(new Event("studentFeedbackUpdated"));
    } catch (err) {
      console.error("Failed to save feedback update:", err);
    }
  }, []);

  // Filter feedbacks for this manager's dining hall
  const hallFeedbacks = useMemo(() => {
    if (selectedHallFilter === "all") return feedbacks;

    // Match by exact hallId, or prefix like "bh-01", or hallName
    const hallPrefix = managerHallId.toLowerCase().split("-")[0] + "-" + managerHallId.toLowerCase().split("-")[1];
    return feedbacks.filter((fb) => {
      const idMatch =
        fb.hallId.toLowerCase() === managerHallId.toLowerCase() ||
        fb.hallId.toLowerCase().includes(hallPrefix) ||
        fb.hallName.toLowerCase().includes(managerHallName.toLowerCase()) ||
        fb.hallName.toLowerCase().includes(hallPrefix);
      return idMatch;
    });
  }, [feedbacks, managerHallId, managerHallName, selectedHallFilter]);

  // Search & Secondary Filters
  const filteredFeedbacks = useMemo(() => {
    return hallFeedbacks.filter((fb) => {
      const q = searchQuery.toLowerCase().trim();
      const matchesSearch =
        !q ||
        fb.studentName.toLowerCase().includes(q) ||
        fb.studentId.includes(q) ||
        fb.comments.toLowerCase().includes(q) ||
        fb.mealName.toLowerCase().includes(q) ||
        (fb.studentHostel && fb.studentHostel.toLowerCase().includes(q));

      const matchesMeal = selectedMeal === "all" || fb.mealType === selectedMeal;
      const matchesRating =
        selectedRating === "all" ||
        (selectedRating === "5" && fb.overallRating === 5) ||
        (selectedRating === "4" && fb.overallRating === 4) ||
        (selectedRating === "3" && fb.overallRating === 3) ||
        (selectedRating === "low" && fb.overallRating <= 2);

      const matchesStatus = selectedStatus === "all" || fb.status === selectedStatus;

      return matchesSearch && matchesMeal && matchesRating && matchesStatus;
    });
  }, [hallFeedbacks, searchQuery, selectedMeal, selectedRating, selectedStatus]);

  // Statistics for this dining hall
  const stats = useMemo(() => {
    const total = hallFeedbacks.length;
    if (total === 0) return { avg: "0.0", total: 0, positivePct: "0%", pendingCount: 0 };

    const sum = hallFeedbacks.reduce((acc, curr) => acc + curr.overallRating, 0);
    const avg = (sum / total).toFixed(1);
    const positive = hallFeedbacks.filter((f) => f.overallRating >= 4).length;
    const positivePct = Math.round((positive / total) * 100) + "%";
    const pendingCount = hallFeedbacks.filter((f) => f.status === "pending").length;

    return { avg, total, positivePct, pendingCount };
  }, [hallFeedbacks]);

  // Open Reply Modal
  const handleOpenReplyModal = (fb: StudentFeedback) => {
    setReplyTargetFeedback(fb);
    setReplyText(fb.adminReply || "");
    setReplyStatus(fb.status === "pending" ? "resolved" : fb.status);
  };

  // Submit Reply
  const handleSubmitReply = (e: React.FormEvent) => {
    e.preventDefault();
    if (!replyTargetFeedback) return;

    const targetId = replyTargetFeedback.id;
    const replyVal = replyText.trim();
    const repliedTime = new Date().toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });

    const updated = feedbacks.map((fb) => {
      if (fb.id === targetId) {
        return {
          ...fb,
          adminReply: replyVal,
          repliedAt: repliedTime,
          status: replyStatus,
        };
      }
      return fb;
    });

    saveFeedbacks(updated);
    setReplyTargetFeedback(null);
    setReplyText("");

    void updateFeedbackInDb(targetId, {
      adminReply: replyVal,
      repliedAt: repliedTime,
      status: replyStatus,
    }).catch(() => {});
  };

  return (
    <div className={styles.feedbackContainer}>
      {/* Header */}
      <div className={styles.pageHeader}>
        <div className={styles.headerTextGroup}>
          <h1 className={styles.pageTitle}>Student Feedbacks &amp; Reviews</h1>
          <p className={styles.pageSubtitle}>
            Live dietary reviews, dish-by-dish quality ratings, and feedback submitted by students of <strong>{managerHallName} ({managerHallId})</strong>.
          </p>
        </div>

        <div className={styles.hallBadgePill}>
          <span className={styles.hallDot} />
          <span>Active Mess: {managerHallName}</span>
        </div>
      </div>

      {/* KPI Summary Cards */}
      <div className={styles.kpiGrid}>
        <div className={styles.kpiCard}>
          <div className={`${styles.kpiIconBox} ${styles.kpiIconAmber}`}>
            <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor">
              <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
            </svg>
          </div>
          <div className={styles.kpiInfo}>
            <span className={styles.kpiValue}>{stats.avg} ★</span>
            <span className={styles.kpiLabel}>Average Meal Satisfaction</span>
          </div>
        </div>

        <div className={styles.kpiCard}>
          <div className={`${styles.kpiIconBox} ${styles.kpiIconBlue}`}>
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
            </svg>
          </div>
          <div className={styles.kpiInfo}>
            <span className={styles.kpiValue}>{stats.total}</span>
            <span className={styles.kpiLabel}>Total Student Reviews</span>
          </div>
        </div>

        <div className={styles.kpiCard}>
          <div className={`${styles.kpiIconBox} ${styles.kpiIconGreen}`}>
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M14 9V5a3 3 0 0 0-3-3l-4 9v11h11.28a2 2 0 0 0 2-1.7l1.38-9a2 2 0 0 0-2-2.3zM7 22H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3" />
            </svg>
          </div>
          <div className={styles.kpiInfo}>
            <span className={styles.kpiValue}>{stats.positivePct}</span>
            <span className={styles.kpiLabel}>Positive Sentiment (4★ &amp; 5★)</span>
          </div>
        </div>

        <div className={styles.kpiCard}>
          <div className={`${styles.kpiIconBox} ${styles.kpiIconOrange}`}>
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="10" />
              <polyline points="12 6 12 12 16 14" />
            </svg>
          </div>
          <div className={styles.kpiInfo}>
            <span className={styles.kpiValue}>{stats.pendingCount}</span>
            <span className={styles.kpiLabel}>Pending Manager Response</span>
          </div>
        </div>
      </div>

      {/* Controls Bar */}
      <div className={styles.controlsBar}>
        <div className={styles.searchBox}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#64748b" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="11" cy="11" r="8" />
            <line x1="21" y1="21" x2="16.65" y2="16.65" />
          </svg>
          <input
            type="text"
            placeholder="Search reviews by student name, roll no, dish, or comments..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className={styles.searchInput}
          />
        </div>

        <div className={styles.filtersGroup}>
          <select
            value={selectedHallFilter}
            onChange={(e) => setSelectedHallFilter(e.target.value)}
            className={styles.filterSelect}
            aria-label="Filter Dining Hall"
          >
            <option value="my-hall">My Dining Hall ({managerHallName})</option>
            <option value="all">All Dining Halls (Campus-Wide)</option>
          </select>

          <select
            value={selectedMeal}
            onChange={(e) => setSelectedMeal(e.target.value)}
            className={styles.filterSelect}
            aria-label="Filter Meal Type"
          >
            <option value="all">All Meals</option>
            <option value="breakfast">Breakfast</option>
            <option value="lunch">Lunch</option>
            <option value="snacks">Snacks</option>
            <option value="dinner">Dinner</option>
          </select>

          <select
            value={selectedRating}
            onChange={(e) => setSelectedRating(e.target.value)}
            className={styles.filterSelect}
            aria-label="Filter Rating"
          >
            <option value="all">All Star Ratings</option>
            <option value="5">5 Stars ★★★★★</option>
            <option value="4">4 Stars ★★★★</option>
            <option value="3">3 Stars ★★★</option>
            <option value="low">1-2 Stars (Critical)</option>
          </select>

          <select
            value={selectedStatus}
            onChange={(e) => setSelectedStatus(e.target.value)}
            className={styles.filterSelect}
            aria-label="Filter Status"
          >
            <option value="all">All Statuses</option>
            <option value="pending">Pending Reply</option>
            <option value="reviewed">Reviewed</option>
            <option value="resolved">Resolved</option>
          </select>
        </div>
      </div>

      {/* Feedbacks List */}
      {filteredFeedbacks.length === 0 ? (
        <div className={styles.emptyState}>
          <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{ margin: "0 auto 1rem auto" }}>
            <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
          </svg>
          <h3 style={{ margin: "0 0 0.5rem 0", color: "#1e293b" }}>No Student Reviews Found</h3>
          <p style={{ margin: 0 }}>There are currently no reviews matching the selected filters for this mess hall.</p>
        </div>
      ) : (
        <div className={styles.feedbackList}>
          {filteredFeedbacks.map((fb) => {
            const initials = fb.studentName
              .split(" ")
              .filter(Boolean)
              .map((w) => w[0])
              .slice(0, 2)
              .join("")
              .toUpperCase();

            return (
              <div key={fb.id} className={styles.feedbackCard}>
                <div className={styles.cardHeaderRow}>
                  <div className={styles.studentMetaGroup}>
                    <div className={styles.avatarSquare}>{initials}</div>
                    <div className={styles.studentDetails}>
                      <span className={styles.studentNameText}>{fb.studentName}</span>
                      <span className={styles.studentSubText}>
                        Roll No: {fb.studentId} • {fb.studentHostel || "Boys Hostel"} • {fb.hallName}
                      </span>
                    </div>
                  </div>

                  <div className={styles.ratingAndStatusRow}>
                    <div className={styles.starsRow}>
                      {[1, 2, 3, 4, 5].map((star) => (
                        <span
                          key={star}
                          className={star <= fb.overallRating ? styles.starFilled : styles.starEmpty}
                        >
                          ★
                        </span>
                      ))}
                    </div>

                    <div>
                      {fb.status === "pending" && (
                        <span className={styles.statusBadgePending}>Pending Reply</span>
                      )}
                      {fb.status === "reviewed" && (
                        <span className={styles.statusBadgeReviewed}>Reviewed</span>
                      )}
                      {fb.status === "resolved" && (
                        <span className={styles.statusBadgeResolved}>Resolved ✓</span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Meal Banner */}
                <div className={styles.mealBanner}>
                  <span className={styles.mealTypePill}>{fb.mealType}</span>
                  <span className={styles.mealNameBold}>{fb.mealName}</span>
                  <span className={styles.mealDateText}>
                    {fb.dayOfWeek}, {fb.dateKey} • {fb.submittedAt}
                  </span>
                </div>

                {/* Dish-by-dish Breakdown */}
                {fb.dishRatings && Object.keys(fb.dishRatings).length > 0 && (
                  <div className={styles.dishRatingsGrid}>
                    {Object.entries(fb.dishRatings).map(([dish, rating]) => (
                      <div key={dish} className={styles.dishRatingPill}>
                        <span className={styles.dishNameText} title={dish}>
                          {dish}
                        </span>
                        <span className={styles.dishStarsText}>
                          {rating} <span style={{ color: "#f59e0b" }}>★</span>
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {/* Student Comment */}
                {fb.comments && <p className={styles.commentText}>{fb.comments}</p>}

                {/* Tags */}
                {fb.selectedTags && fb.selectedTags.length > 0 && (
                  <div className={styles.tagsRow}>
                    {fb.selectedTags.map((tag) => (
                      <span key={tag} className={styles.tagPill}>
                        #{tag}
                      </span>
                    ))}
                  </div>
                )}

                {/* Photo Attachments */}
                {fb.photos && fb.photos.length > 0 && (
                  <div className={styles.photoGallery}>
                    {fb.photos.map((photo) => (
                      <img
                        key={photo.id}
                        src={photo.dataUrl}
                        alt={photo.name}
                        className={styles.photoThumbnail}
                        onClick={() => setPhotoPreviewUrl(photo.dataUrl)}
                        title="Click to view image"
                      />
                    ))}
                  </div>
                )}

                {/* Manager Reply Display */}
                {fb.adminReply && (
                  <div className={styles.replyContainer}>
                    <div className={styles.replyHeader}>
                      <span>Official Response from Mess Management:</span>
                      {fb.repliedAt && <span>{fb.repliedAt}</span>}
                    </div>
                    <p className={styles.replyBodyText}>{fb.adminReply}</p>
                  </div>
                )}

                {/* Actions */}
                <div className={styles.cardFooterActions}>
                  <button
                    type="button"
                    onClick={() => handleOpenReplyModal(fb)}
                    className={styles.btnReplyModal}
                  >
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                      <polyline points="9 17 4 12 9 7" />
                      <path d="M20 18v-2a4 4 0 0 0-4-4H4" />
                    </svg>
                    <span>{fb.adminReply ? "Edit Response" : "Respond to Student"}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Manager Reply Modal */}
      {replyTargetFeedback && (
        <div className={styles.modalOverlay} onClick={() => setReplyTargetFeedback(null)}>
          <div className={styles.modalCard} onClick={(e) => e.stopPropagation()}>
            <div className={styles.modalHeader}>
              <h3 className={styles.modalTitle}>
                Respond to Feedback — {replyTargetFeedback.studentName}
              </h3>
              <button
                type="button"
                onClick={() => setReplyTargetFeedback(null)}
                className={styles.modalCloseBtn}
                aria-label="Close dialog"
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            </div>

            <form onSubmit={handleSubmitReply}>
              <div className={styles.modalBody}>
                <div className={styles.replyContextBox}>
                  <strong>Student Review:</strong> &quot;{replyTargetFeedback.comments || "No written comments."}&quot;
                  <br />
                  <span style={{ fontSize: "0.8rem", color: "#64748b" }}>
                    Meal: {replyTargetFeedback.mealName} ({replyTargetFeedback.overallRating} ★)
                  </span>
                </div>

                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>Manager Response / Resolution Note *</label>
                  <textarea
                    required
                    rows={4}
                    placeholder="e.g. Thank you for your feedback! The Head Chef has adjusted the seasoning balance for future services..."
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    className={styles.textareaField}
                  />
                </div>

                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>Set Review Status *</label>
                  <select
                    value={replyStatus}
                    onChange={(e) => setReplyStatus(e.target.value as FeedbackStatus)}
                    className={styles.selectField}
                  >
                    <option value="resolved">Mark as Resolved (Action Taken)</option>
                    <option value="reviewed">Mark as Reviewed (Under Monitoring)</option>
                    <option value="pending">Keep as Pending</option>
                  </select>
                </div>
              </div>

              <div className={styles.modalFooter}>
                <button
                  type="button"
                  onClick={() => setReplyTargetFeedback(null)}
                  className={styles.btnCancel}
                >
                  Cancel
                </button>
                <button type="submit" className={styles.btnSubmitReply}>
                  Send Response to Student
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Photo Enlarge Modal */}
      {photoPreviewUrl && (
        <div className={styles.modalOverlay} onClick={() => setPhotoPreviewUrl(null)}>
          <div
            style={{
              position: "relative",
              maxWidth: "800px",
              maxHeight: "85vh",
              backgroundColor: "#ffffff",
              padding: "1rem",
              borderRadius: "12px",
              boxShadow: "0 25px 50px rgba(0,0,0,0.3)",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setPhotoPreviewUrl(null)}
              className={styles.modalCloseBtn}
              style={{ position: "absolute", top: "10px", right: "10px", zIndex: 10 }}
              aria-label="Close preview"
            >
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
            <img
              src={photoPreviewUrl}
              alt="Student meal submission full size"
              style={{
                width: "100%",
                height: "auto",
                maxHeight: "75vh",
                objectFit: "contain",
                borderRadius: "8px",
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
