"use client";

import React, { useState, useEffect, useCallback } from "react";
import Image from "next/image";
import useEmblaCarousel from "embla-carousel-react";
import Autoplay from "embla-carousel-autoplay";
import styles from "./FoodCarouselSlider.module.css";

const FOOD_SLIDES = [
  {
    id: "paneer-rice",
    src: "/images/food/paneer-rice.jpg",
    alt: "Paneer Makhani and Basmati Rice",
  },
  {
    id: "masala-dosa",
    src: "/images/food/masala-dosa.jpg",
    alt: "Crispy Masala Dosa with Sambar and Chutneys",
  },
  {
    id: "aloo-paratha",
    src: "/images/food/aloo-paratha.jpg",
    alt: "Stuffed Aloo Paratha with Curd and Pickle",
  },
  {
    id: "chole-bhature",
    src: "/images/food/chole-bhature.jpg",
    alt: "Pindi Chole Bhature",
  },
];

export default function FoodCarouselSlider() {
  const [activeIndex, setActiveIndex] = useState(0);
  const [autoplayPlugin] = useState(() =>
    Autoplay({ delay: 3200, stopOnInteraction: false })
  );

  const [emblaRef, emblaApi] = useEmblaCarousel(
    {
      loop: true,
      dragFree: false,
      align: "center",
    },
    [autoplayPlugin]
  );

  useEffect(() => {
    if (!emblaApi) return;

    const onSelect = () => {
      setActiveIndex(emblaApi.selectedScrollSnap());
    };

    emblaApi.on("select", onSelect);
    emblaApi.on("reInit", onSelect);

    return () => {
      emblaApi.off("select", onSelect);
      emblaApi.off("reInit", onSelect);
    };
  }, [emblaApi]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        emblaApi?.scrollPrev();
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        emblaApi?.scrollNext();
      }
    },
    [emblaApi]
  );

  return (
    <div
      className={styles.showcaseWrap}
      onKeyDown={handleKeyDown}
      role="region"
      aria-roledescription="carousel"
      aria-label="Mess Food Carousel"
    >
      <div
        ref={emblaRef}
        className={styles.viewport}
        onDoubleClick={() => emblaApi?.scrollNext()}
      >
        <div className={styles.track}>
          {FOOD_SLIDES.map((slide, idx) => (
            <div
              key={slide.id}
              className={styles.slide}
              role="group"
              aria-roledescription="slide"
            >
              <Image
                src={slide.src}
                alt={slide.alt}
                fill
                sizes="(min-width: 992px) 52vw, 100vw"
                priority={idx === 0}
                className={styles.slideImage}
                draggable={false}
              />
            </div>
          ))}
        </div>
      </div>

      <div className={styles.dotsBar} role="tablist" aria-label="Slide selector">
        {FOOD_SLIDES.map((slide, idx) => (
          <button
            key={slide.id}
            type="button"
            role="tab"
            aria-selected={idx === activeIndex}
            aria-label={slide.alt}
            onClick={() => emblaApi?.scrollTo(idx)}
            className={`${styles.dotBtn} ${idx === activeIndex ? styles.dotBtnActive : ""}`}
          />
        ))}
      </div>
    </div>
  );
}
