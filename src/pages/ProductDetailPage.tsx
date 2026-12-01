import React, { useState, useEffect } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { HOME_FAQS } from '../data/products';
import { useStore, mapBackendProduct, BackendProduct } from '../context/StoreContext';
import { shippingService, productService } from '../services/storeServices';
import { ApiError } from '../services/apiClient';
import { CircularLoader } from '../components/ui/CircularLoader';
import { PageTransitionLoader } from '../components/ui/PageTransitionLoader';
import type { Product } from '../types/store';

export const ProductDetailPage: React.FC = () => {
    const { slug } = useParams<{ slug: string }>();
    const navigate = useNavigate();
    const {
        products,
        productsLoading,
        addToCart,
        customer,
        toggleWishlist,
        isInWishlist,
        isProductAdding,
    } = useStore();

    const [directProduct, setDirectProduct] = useState<Product | null>(null);
    const [detailLoading, setDetailLoading] = useState(false);
    const [detailError, setDetailError] = useState(false);

    useEffect(() => {
        if (!slug) return;
        const found = products.find((p) => p.slug === slug);
        if (found) {
            setDirectProduct(found);
            setDetailError(false);
            return;
        }

        let active = true;
        setDetailLoading(true);
        setDetailError(false);

        productService
            .getBySlug(slug)
            .then((res: unknown) => {
                if (!active) return;
                if (res && typeof res === 'object') {
                    setDirectProduct(mapBackendProduct(res as BackendProduct));
                } else {
                    setDetailError(true);
                }
            })
            .catch(() => {
                if (active) setDetailError(true);
            })
            .finally(() => {
                if (active) setDetailLoading(false);
            });

        return () => {
            active = false;
        };
    }, [slug, products]);

    const product = directProduct ?? products.find((p) => p.slug === slug) ?? null;
    const isLitter = product?.slug === 'clumping-cat-litter';

    const [packSize, setPackSize] = useState<'5 kg' | '10 kg'>('5 kg');
    const [purchasePlan, setPurchasePlan] = useState<'subscribe' | 'onetime'>('subscribe');
    const [pincode, setPincode] = useState('');
    const [pinResult, setPinResult] = useState<string | null>(null);
    const [showClumpModal, setShowClumpModal] = useState(false);
    const [bundleAdded, setBundleAdded] = useState(false);
    const [actionError, setActionError] = useState<string | null>(null);
    const [isBuyingNow, setIsBuyingNow] = useState(false);
    const [activeIndex, setActiveIndex] = useState<number>(0);
    const [touchStart, setTouchStart] = useState<{ x: number; y: number } | null>(null);
    const [touchDeltaX, setTouchDeltaX] = useState<number>(0);

    useEffect(() => {
        setActiveIndex(0);
    }, [product?.id, slug]);

    if ((productsLoading || detailLoading) && !product && !detailError) {
        return <PageTransitionLoader message="Loading product details..." />;
    }

    if (!product || detailError) {
        return (
            <div className="max-w-[1240px] mx-auto px-4 sm:px-6 py-20 text-center">
                <h1 className="font-serif text-3xl text-[#133527] mb-3">Product not found</h1>
                <p className="text-stone-500 mb-6 text-sm">
                    The requested product does not exist or is currently unlisted.
                </p>
                <Link to="/shop" className="px-6 py-3 rounded-full bg-black text-white text-sm font-semibold">
                    Back to Shop
                </Link>
            </div>
        );
    }

    const galleryImages = React.useMemo(() => {
        const raw =
            product.gallery && product.gallery.length > 0
                ? product.gallery
                : product.images && product.images.length > 0
                    ? product.images
                    : [product.image];
        const unique = Array.from(new Set(raw.filter(Boolean)));
        return unique.length > 0 ? unique : ['/placeholder-product.png'];
    }, [product.gallery, product.images, product.image]);

    const safeIndex = activeIndex >= 0 && activeIndex < galleryImages.length ? activeIndex : 0;

    const goToPrev = () => {
        setActiveIndex((prev) => (prev <= 0 ? galleryImages.length - 1 : prev - 1));
    };

    const goToNext = () => {
        setActiveIndex((prev) => (prev >= galleryImages.length - 1 ? 0 : prev + 1));
    };

    const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
        if (galleryImages.length <= 1) return;
        const touch = e.touches[0];
        setTouchStart({ x: touch.clientX, y: touch.clientY });
        setTouchDeltaX(0);
    };

    const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
        if (!touchStart || galleryImages.length <= 1) return;
        const touch = e.touches[0];
        const dx = touch.clientX - touchStart.x;
        const dy = touch.clientY - touchStart.y;
        // Only engage horizontal swipe if horizontal intent clearly exceeds vertical scroll
        if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 10) {
            setTouchDeltaX(dx);
        }
    };

    const handleTouchEnd = () => {
        if (!touchStart || galleryImages.length <= 1) {
            setTouchStart(null);
            setTouchDeltaX(0);
            return;
        }
        if (touchDeltaX <= -45) {
            goToNext();
        } else if (touchDeltaX >= 45) {
            goToPrev();
        }
        setTouchStart(null);
        setTouchDeltaX(0);
    };

    const activeVariant = isLitter
        ? product.variants.find((v) => v.label === packSize) ?? product.variants[0]
        : product.variants[0];
    const activePrice = activeVariant?.price ?? product.price ?? 0;
    const activeUnit = activeVariant?.label ?? product.unitLabel;
    const isOutOfStock = product.isComingSoon
        ? true
        : activeVariant
            ? !activeVariant.isAvailable || activeVariant.stockQuantity <= 0
            : product.stockQuantity <= 0;

    const handlePrimaryCta = async () => {
        if (isOutOfStock) return;
        setActionError(null);
        try {
            await addToCart(product, {
                variantId: activeVariant?.id,
                variantLabel: activeUnit,
                unitPrice: activePrice,
                isSubscription: purchasePlan === 'subscribe',
                frequencyWeeks: 4,
            });
        } catch (err) {
            setActionError(err instanceof ApiError ? err.message : 'Unable to add item to cart.');
        }
    };

    const handleBuyNow = async () => {
        if (isOutOfStock || isBuyingNow) return;
        setIsBuyingNow(true);
        setActionError(null);
        try {
            await addToCart(product, {
                variantId: activeVariant?.id,
                variantLabel: activeUnit,
                unitPrice: activePrice,
                isSubscription: purchasePlan === 'subscribe',
                frequencyWeeks: 4,
            });
            navigate(customer ? '/checkout' : '/login?redirect=/checkout');
        } catch (err) {
            setActionError(err instanceof ApiError ? err.message : 'Unable to proceed with Buy Now.');
        } finally {
            setIsBuyingNow(false);
        }
    };

    return (
        <div className="bg-white">
            {/* Breadcrumb Navigation */}
            <nav aria-label="Breadcrumb" className="max-w-[1240px] mx-auto px-4 sm:px-6 pt-6 pb-2">
                <ol className="flex items-center space-x-2 text-[13px] text-gray-500">
                    <li>
                        <Link className="hover:text-gray-900 transition-colors" to="/">
                            Home
                        </Link>
                    </li>
                    <li>
                        <span className="text-gray-400">/</span>
                    </li>
                    <li>
                        <Link
                            className="hover:text-gray-900 transition-colors"
                            to={
                                product.petCategory === 'dogs'
                                    ? '/shop?category=dogs'
                                    : product.petCategory === 'cats'
                                        ? '/shop?category=cats'
                                        : '/shop'
                            }
                        >
                            {product.petCategory === 'dogs'
                                ? 'Dogs'
                                : product.petCategory === 'cats'
                                    ? 'Cats'
                                    : 'Shop'}
                        </Link>
                    </li>
                    <li>
                        <span className="text-gray-400">/</span>
                    </li>
                    <li className="text-gray-900 font-medium">{product.shortName}</li>
                </ol>
            </nav>

            {/* Product Overview Section */}
            <section className="max-w-[1240px] mx-auto px-4 sm:px-6 py-6 pb-16">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 xl:gap-14 items-start">
                    {/* Left Column: Amazon-Style Multi-Image Gallery */}
                    <div className="lg:col-span-6 flex flex-col gap-4 w-full min-w-0">
                        <div
                            className="w-full bg-[#fbfbfb] rounded-2xl border border-gray-200/80 p-4 sm:p-8 flex items-center justify-center relative overflow-hidden aspect-[4/4.5] shadow-xs select-none touch-pan-y"
                            onTouchStart={handleTouchStart}
                            onTouchMove={handleTouchMove}
                            onTouchEnd={handleTouchEnd}
                            data-purpose="product-gallery-viewport"
                        >
                            {!product.isComingSoon && (
                                <button
                                    type="button"
                                    aria-label={isInWishlist(product.id) ? 'Remove from wishlist' : 'Add to wishlist'}
                                    onClick={() => toggleWishlist(product.id)}
                                    className={`absolute top-4 right-4 sm:top-6 sm:right-6 z-20 w-11 h-11 rounded-full bg-white/90 backdrop-blur flex items-center justify-center transition-all shadow-sm hover:scale-110 ${isInWishlist(product.id) ? 'text-error' : 'text-neutral-500 hover:text-error'
                                        }`}
                                >
                                    <span
                                        className="material-symbols-outlined text-[24px]"
                                        style={isInWishlist(product.id) ? { fontVariationSettings: "'FILL' 1" } : undefined}
                                    >
                                        favorite
                                    </span>
                                </button>
                            )}

                            {/* Image Counter Pill */}
                            {galleryImages.length > 1 && (
                                <span
                                    className="absolute top-4 left-4 sm:top-6 sm:left-6 z-20 bg-black/75 text-white text-xs font-semibold px-3 py-1 rounded-full tabular-nums"
                                    data-purpose="gallery-counter"
                                >
                                    {safeIndex + 1} / {galleryImages.length}
                                </span>
                            )}

                            {/* Previous Button */}
                            {galleryImages.length > 1 && (
                                <button
                                    type="button"
                                    onClick={goToPrev}
                                    aria-label="Previous image"
                                    className="absolute left-3 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-white/90 hover:bg-white border border-gray-200 shadow-sm flex items-center justify-center text-gray-800 transition-all hover:scale-105 cursor-pointer"
                                >
                                    <span className="material-symbols-outlined text-[22px]">chevron_left</span>
                                </button>
                            )}

                            {/* Main Image */}
                            <img
                                key={galleryImages[safeIndex]}
                                src={galleryImages[safeIndex]}
                                alt={`${product.name} — view ${safeIndex + 1}`}
                                className="w-full h-full object-contain rounded-xl transition-transform duration-200"
                                style={
                                    touchDeltaX !== 0
                                        ? { transform: `translateX(${Math.max(-60, Math.min(60, touchDeltaX * 0.4))}px)` }
                                        : undefined
                                }
                                decoding="async"
                                loading="eager"
                                onError={(e) => {
                                    (e.target as HTMLImageElement).src = '/placeholder-product.png';
                                }}
                            />

                            {/* Next Button */}
                            {galleryImages.length > 1 && (
                                <button
                                    type="button"
                                    onClick={goToNext}
                                    aria-label="Next image"
                                    className="absolute right-3 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-white/90 hover:bg-white border border-gray-200 shadow-sm flex items-center justify-center text-gray-800 transition-all hover:scale-105 cursor-pointer"
                                >
                                    <span className="material-symbols-outlined text-[22px]">chevron_right</span>
                                </button>
                            )}
                        </div>

                        {/* Mobile Pagination Dots */}
                        {galleryImages.length > 1 && (
                            <div className="flex sm:hidden items-center justify-center gap-2 py-1" aria-label="Image pagination">
                                {galleryImages.map((_, idx) => (
                                    <button
                                        key={idx}
                                        type="button"
                                        onClick={() => setActiveIndex(idx)}
                                        aria-label={`Go to image ${idx + 1}`}
                                        className={`h-2 rounded-full transition-all ${safeIndex === idx ? 'w-6 bg-[#104332]' : 'w-2 bg-gray-300'
                                            }`}
                                    />
                                ))}
                            </div>
                        )}

                        {/* Gallery Thumbnails Strip */}
                        {galleryImages.length > 1 && (
                            <div className="flex items-center gap-3 pt-1 overflow-x-auto pb-2 max-w-full">
                                {galleryImages.map((imgUrl, idx) => {
                                    const isSelected = safeIndex === idx;
                                    return (
                                        <button
                                            key={`${imgUrl}-${idx}`}
                                            type="button"
                                            onClick={() => setActiveIndex(idx)}
                                            aria-label={`View image ${idx + 1}`}
                                            aria-current={isSelected ? 'true' : undefined}
                                            className={`relative w-20 h-20 rounded-xl overflow-hidden border-2 transition-all p-1 bg-white cursor-pointer shrink-0 ${isSelected ? 'border-[#104332] ring-2 ring-[#104332]/20 shadow-sm' : 'border-gray-200 hover:border-gray-400'
                                                }`}
                                        >
                                            <img
                                                src={imgUrl}
                                                alt={`${product.name} thumbnail ${idx + 1}`}
                                                className="w-full h-full object-contain rounded-lg"
                                                loading={idx === 0 ? 'eager' : 'lazy'}
                                                decoding="async"
                                                onError={(e) => {
                                                    (e.target as HTMLImageElement).src = '/placeholder-product.png';
                                                }}
                                            />
                                        </button>
                                    );
                                })}
                            </div>
                        )}
                    </div>

                    {/* Right Column: Coming Soon View vs. Active Purchasing View */}
                    {product.isComingSoon ? (
                        <div className="lg:col-span-6 flex flex-col">
                            <div className="flex flex-wrap items-center gap-2 mb-3">
                                <span className="bg-[#104332] text-white text-xs font-bold px-3.5 py-1 rounded-full uppercase tracking-wider">
                                    Coming Soon
                                </span>
                                {product.petCategory && (
                                    <span className="border border-gray-300 text-gray-800 text-xs font-semibold px-3 py-0.5 rounded-full uppercase tracking-wider">
                                        {product.petCategory === 'cats'
                                            ? 'For Cats'
                                            : product.petCategory === 'dogs'
                                                ? 'For Dogs'
                                                : 'Cats & Dogs'}
                                    </span>
                                )}
                            </div>

                            <h1 className="font-serif text-3xl sm:text-[40px] leading-[1.15] text-[#133527] font-semibold tracking-tight">
                                {product.name}
                            </h1>

                            <div className="mt-6 p-6 rounded-2xl border border-[#104332]/20 bg-[#f6faf8]">
                                <p className="text-sm font-bold text-[#104332] uppercase tracking-wider mb-1.5">
                                    Not Yet Available for Purchase
                                </p>
                                <p className="text-sm text-gray-700 leading-relaxed">
                                    This product is currently marked as <strong>Coming Soon</strong>. Pricing, pack sizes,
                                    and ordering availability will be announced once finalized.
                                </p>
                            </div>

                            {product.description && (
                                <p className="mt-6 text-sm text-gray-600 leading-relaxed">{product.description}</p>
                            )}

                            <div className="mt-8">
                                <Link
                                    to="/shop"
                                    className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-black text-white text-sm font-semibold hover:bg-neutral-800 transition-colors"
                                >
                                    <span>Browse available products</span>
                                    <span aria-hidden="true">→</span>
                                </Link>
                            </div>
                        </div>
                    ) : (
                        <div className="lg:col-span-6 flex flex-col">
                            <div className="flex items-center gap-2 mb-3">
                                <span className="bg-black text-white text-xs font-semibold px-3 py-1 rounded-full">
                                    {product.badge ?? 'Bestseller'}
                                </span>
                                <span className="border border-gray-800 text-gray-900 text-xs font-medium px-3 py-0.5 rounded-full">
                                    Made in India
                                </span>
                            </div>

                            <h1 className="font-serif text-3xl sm:text-[40px] leading-[1.15] text-[#133527] font-semibold tracking-tight">
                                {product.name}
                            </h1>

                            <div className="flex items-center gap-2 mt-3 mb-4">
                                <div aria-label="5 out of 5 stars" className="flex text-black text-sm tracking-tighter">
                                    ★★★★★
                                </div>
                                <span className="text-sm font-semibold text-gray-900">{product.rating}</span>
                                <span className="text-xs text-gray-400">·</span>
                                <a
                                    className="text-sm font-medium text-gray-600 underline underline-offset-2 hover:text-black"
                                    href="#reviews"
                                >
                                    {product.reviewCount} reviews
                                </a>
                            </div>

                            <div className="flex items-baseline gap-2 pb-5 border-b border-gray-100">
                                <span className="text-2xl sm:text-3xl font-bold tracking-tight text-gray-950">
                                    ₹ {activePrice.toLocaleString('en-IN')}
                                </span>
                                <span className="text-2xl sm:text-3xl font-semibold text-gray-700">
                                    · {activeUnit}
                                </span>
                                <span className="text-xs text-gray-500 font-normal ml-1">incl. of all taxes</span>
                            </div>

                            {isLitter && (
                                <div className="mt-6">
                                    <label className="block text-xs font-bold text-gray-900 mb-2 uppercase tracking-wide">
                                        Pack size
                                    </label>
                                    <div className="flex items-center gap-3">
                                        {(['5 kg', '10 kg'] as const).map((sz) => (
                                            <button
                                                key={sz}
                                                type="button"
                                                onClick={() => setPackSize(sz)}
                                                className={
                                                    packSize === sz
                                                        ? 'px-7 py-2.5 rounded-full bg-black text-white text-sm font-medium border border-black shadow-xs'
                                                        : 'px-7 py-2.5 rounded-full bg-white text-gray-800 text-sm font-medium border border-gray-300 hover:border-gray-500 transition-colors'
                                                }
                                            >
                                                {sz}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            )}

                            {/* Purchase Type Selector */}
                            <fieldset className="mt-6 space-y-3">
                                <legend className="sr-only">Choose a purchase option</legend>
                                <label
                                    onClick={() => setPurchasePlan('subscribe')}
                                    className={`relative flex items-center justify-between p-4 rounded-xl cursor-pointer transition-colors ${purchasePlan === 'subscribe'
                                        ? 'border-2 border-black bg-white'
                                        : 'border border-gray-300 bg-white hover:border-gray-400'
                                        }`}
                                >
                                    <div className="flex items-center gap-3">
                                        <input
                                            checked={purchasePlan === 'subscribe'}
                                            onChange={() => setPurchasePlan('subscribe')}
                                            className="w-4 h-4 accent-black"
                                            name="purchase_plan"
                                            type="radio"
                                        />
                                        <div>
                                            <div className="font-bold text-sm text-gray-900">Subscribe &amp; save</div>
                                            <div className="text-xs text-gray-500 mt-0.5">
                                                Delivered every 4 weeks · skip or cancel any time
                                            </div>
                                        </div>
                                    </div>
                                    <span className="bg-black text-white text-[11px] font-bold px-2.5 py-1 rounded uppercase tracking-wider">
                                        Save 15%
                                    </span>
                                </label>

                                <label
                                    onClick={() => setPurchasePlan('onetime')}
                                    className={`relative flex items-center justify-between p-4 rounded-xl cursor-pointer transition-colors ${purchasePlan === 'onetime'
                                        ? 'border-2 border-black bg-white'
                                        : 'border border-gray-300 bg-white hover:border-gray-400'
                                        }`}
                                >
                                    <div className="flex items-center gap-3">
                                        <input
                                            checked={purchasePlan === 'onetime'}
                                            onChange={() => setPurchasePlan('onetime')}
                                            className="w-4 h-4 accent-black"
                                            name="purchase_plan"
                                            type="radio"
                                        />
                                        <div>
                                            <div className="font-semibold text-sm text-gray-900">One-time purchase</div>
                                            <div className="text-xs text-gray-500 mt-0.5">Pay once, no subscription</div>
                                        </div>
                                    </div>
                                    <span className="bg-black text-white text-[11px] font-semibold px-2.5 py-1 rounded">
                                        Standard
                                    </span>
                                </label>
                            </fieldset>

                            {/* Primary Call to Action Buttons */}
                            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 mt-6">
                                <button
                                    type="button"
                                    disabled={isOutOfStock || (product && isProductAdding(product.id))}
                                    onClick={handlePrimaryCta}
                                    className="sm:col-span-7 bg-black hover:bg-gray-900 text-white font-semibold py-3.5 px-6 rounded-full text-sm sm:text-base tracking-wide transition-all shadow-md active:scale-[0.99] text-center disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                                >
                                    {product && isProductAdding(product.id) ? (
                                        <CircularLoader size="sm" color="white" inlineText="Adding to cart..." label="Adding product to cart" />
                                    ) : isOutOfStock ? (
                                        'Out of stock'
                                    ) : purchasePlan === 'subscribe' ? (
                                        `Subscribe · ${activeUnit}`
                                    ) : (
                                        `Add to cart · ${activeUnit}`
                                    )}
                                </button>
                                <button
                                    type="button"
                                    disabled={isOutOfStock || isBuyingNow}
                                    onClick={handleBuyNow}
                                    className="sm:col-span-3 bg-white hover:bg-gray-50 border border-gray-900 text-gray-900 font-semibold py-3.5 px-4 rounded-full text-sm sm:text-base tracking-wide transition-all text-center disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center justify-center gap-1.5"
                                >
                                    {isBuyingNow ? (
                                        <CircularLoader size="xs" color="currentColor" inlineText="Loading..." label="Processing Buy Now" />
                                    ) : (
                                        'Buy now'
                                    )}
                                </button>
                                <button
                                    type="button"
                                    aria-label={isInWishlist(product.id) ? 'Remove from wishlist' : 'Add to wishlist'}
                                    onClick={() => toggleWishlist(product.id)}
                                    className={`sm:col-span-2 flex items-center justify-center py-3.5 px-3 rounded-full border transition-all ${isInWishlist(product.id)
                                        ? 'border-error text-error bg-error-container/20'
                                        : 'border-gray-300 text-gray-700 hover:border-gray-500 hover:text-error'
                                        }`}
                                    title={isInWishlist(product.id) ? 'Saved to wishlist' : 'Add to wishlist'}
                                >
                                    <span
                                        className="material-symbols-outlined text-[24px]"
                                        style={isInWishlist(product.id) ? { fontVariationSettings: "'FILL' 1" } : undefined}
                                    >
                                        favorite
                                    </span>
                                </button>
                            </div>
                            {actionError && (
                                <p className="text-xs text-error mt-2 font-medium">{actionError}</p>
                            )}

                            {/* Delivery Pincode Check Form */}
                            <div className="mt-6 pt-5 border-t border-gray-100">
                                <form
                                    className="flex flex-col sm:flex-row sm:items-center gap-3"
                                    onSubmit={async (e) => {
                                        e.preventDefault();
                                        if (!/^[0-9]{6}$/.test(pincode)) return;
                                        try {
                                            const res = await shippingService.checkPincode(pincode);
                                            setPinResult(
                                                res.serviceable
                                                    ? `Express delivery in ${res.estimatedDays} available for ${res.pincode} (COD & Free Shipping > ₹499).`
                                                    : `PIN code ${res.pincode} is not serviceable.`
                                            );
                                        } catch {
                                            setPinResult('Unable to verify PIN code right now.');
                                        }
                                    }}
                                >
                                    <span className="text-xs font-semibold text-gray-800 whitespace-nowrap min-w-max">
                                        Check delivery
                                    </span>
                                    <div className="flex-1 flex gap-2">
                                        <input
                                            className="flex-1 text-sm border border-gray-300 rounded-lg px-3.5 py-2 focus:ring-black focus:border-black placeholder:text-gray-400"
                                            maxLength={6}
                                            placeholder="Enter pincode"
                                            type="text"
                                            value={pincode}
                                            onChange={(e) => setPincode(e.target.value)}
                                        />
                                        <button
                                            className="bg-black hover:bg-gray-800 text-white text-xs font-bold px-5 py-2.5 rounded-lg tracking-wider transition-colors"
                                            type="submit"
                                        >
                                            Check
                                        </button>
                                    </div>
                                </form>
                                {pinResult && (
                                    <p className="text-xs text-emerald-800 font-medium mt-2">{pinResult}</p>
                                )}
                            </div>

                            {/* Key Benefit Icon Highlights */}
                            <div className="grid grid-cols-2 gap-y-3.5 gap-x-4 mt-6 pt-5 border-t border-gray-100 text-xs text-gray-700 font-medium">
                                <div className="flex items-center gap-2">
                                    <span className="material-symbols-outlined text-[18px] text-emerald-800">
                                        check_circle
                                    </span>
                                    <span>Strong clumping</span>
                                </div>
                                <div className="flex items-center gap-2">
                                    <span className="material-symbols-outlined text-[18px] text-emerald-800">
                                        filter_alt
                                    </span>
                                    <span>Odour control</span>
                                </div>
                                <div className="flex items-center gap-2">
                                    <span className="material-symbols-outlined text-[18px] text-emerald-800">
                                        local_shipping
                                    </span>
                                    <span>Long lasting</span>
                                </div>
                                <div className="flex items-center gap-2">
                                    <span className="material-symbols-outlined text-[18px] text-emerald-800">
                                        air
                                    </span>
                                    <span>99.9% dust free</span>
                                </div>
                            </div>
                        </div>
                    )}
                </div>
            </section>

            {!product.isComingSoon && (
                <>
                    {/* How To Use Section */}
                    <section className="w-full bg-[#0a3528] text-white py-16 px-4 sm:px-6 lg:px-8">
                        <div className="max-w-[1240px] mx-auto">
                            <h2 className="font-serif text-3xl sm:text-4xl text-white font-normal mb-10">
                                How to use
                            </h2>
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                                {[
                                    { n: 1, title: 'Pour', desc: 'Fill a clean, dry tray 5–7 cm deep.' },
                                    { n: 2, title: 'Scoop', desc: 'Lift out clumps and solid waste every day.' },
                                    { n: 3, title: 'Top up', desc: 'Add fresh litter to keep the depth even.' },
                                    { n: 4, title: 'Refresh', desc: "Replace it fully every 4 weeks. Don't flush." },
                                ].map((step) => (
                                    <div
                                        key={step.n}
                                        className="bg-[#104334]/80 border border-emerald-800/60 rounded-2xl p-6 flex flex-col justify-between h-44 hover:border-emerald-600 transition-colors"
                                    >
                                        <div className="w-8 h-8 rounded-full bg-black/80 flex items-center justify-center font-bold text-sm text-white">
                                            {step.n}
                                        </div>
                                        <div>
                                            <h3 className="font-semibold text-base text-white">{step.title}</h3>
                                            <p className="text-xs text-emerald-100/80 mt-1 leading-relaxed">{step.desc}</p>
                                        </div>
                                    </div>
                                ))}
                            </div>

                            {/* Demonstration Video Card */}
                            <div
                                onClick={() => setShowClumpModal(true)}
                                className="mt-6 border border-emerald-800/60 rounded-2xl p-10 sm:p-14 flex flex-col items-center justify-center text-center bg-[#0d3f30]/60 hover:bg-[#0d3f30]/80 transition-colors cursor-pointer group"
                            >
                                <button
                                    aria-label="Play video demonstration"
                                    className="w-12 h-12 rounded-full bg-black/90 flex items-center justify-center group-hover:scale-110 transition-transform mb-4 shadow-lg border border-emerald-600/30"
                                    type="button"
                                >
                                    <span className="material-symbols-outlined text-white text-[24px]">play_arrow</span>
                                </button>
                                <p className="text-base font-semibold text-white tracking-wide">
                                    See the 15-second clump test
                                </p>
                                <p className="text-xs text-emerald-200/80 mt-1 font-light">
                                    Pour water. Wait. Scoop the clump.
                                </p>
                            </div>
                        </div>
                    </section>

                    {/* FAQ and Cross-Sell Bundle */}
                    <section className="max-w-[1240px] mx-auto px-4 sm:px-6 py-16 lg:py-20" id="reviews">
                        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                            <div className="lg:col-span-7">
                                <h2 className="font-serif text-3xl sm:text-[34px] text-emerald-950 font-normal mb-8">
                                    Questions pet parents ask
                                </h2>
                                <div className="space-y-3">
                                    {HOME_FAQS.map((faq) => (
                                        <details
                                            key={faq.id}
                                            className="group border border-gray-200 rounded-xl overflow-hidden bg-white shadow-2xs"
                                            open={faq.defaultOpen}
                                        >
                                            <summary className="flex justify-between items-center px-6 py-4.5 cursor-pointer font-semibold text-sm text-gray-900 select-none">
                                                <span>{faq.question}</span>
                                                <span className="text-lg font-light text-gray-500 group-open:hidden">+</span>
                                                <span className="text-lg font-light text-gray-500 hidden group-open:inline">
                                                    −
                                                </span>
                                            </summary>
                                            <div className="px-6 pb-5 pt-1 text-xs sm:text-[13px] text-gray-600 leading-relaxed">
                                                {faq.answer}
                                            </div>
                                        </details>
                                    ))}
                                </div>
                            </div>

                            <div className="lg:col-span-5 lg:ml-4">
                                <div className="border border-gray-200 rounded-2xl p-6 sm:p-7 bg-white shadow-xs">
                                    <h3 className="font-serif text-xl sm:text-2xl text-emerald-950 font-normal mb-6">
                                        Frequently bought together
                                    </h3>
                                    <div className="space-y-4">
                                        <div className="flex items-center gap-3.5 pb-4 border-b border-gray-100">
                                            <div className="w-14 h-14 bg-gray-50 border border-gray-200 rounded-lg flex items-center justify-center p-1 flex-shrink-0 overflow-hidden">
                                                <img
                                                    src={
                                                        products.find((p) => p.slug === 'clumping-cat-litter')?.image ??
                                                        'https://pub-a819157930004994bc15a67f7d5a6909.r2.dev/products/clumping-cat-litter/main-v2.jpg'
                                                    }
                                                    alt="Clumping Cat Litter 5 kg"
                                                    className="w-full h-full object-contain"
                                                />
                                            </div>
                                            <div>
                                                <h4 className="text-sm font-semibold text-gray-900">This litter · 5 kg</h4>
                                                <p className="text-xs text-gray-600 mt-0.5">₹ 699</p>
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-3.5 pb-2">
                                            <div className="w-14 h-14 bg-gray-50 border border-gray-200 rounded-lg flex items-center justify-center p-1 flex-shrink-0 overflow-hidden">
                                                <img
                                                    src={
                                                        products.find((p) => p.slug === 'soft-silky-dog-shampoo')?.image ??
                                                        'https://pub-a819157930004994bc15a67f7d5a6909.r2.dev/products/soft-silky-dog-shampoo/main-v2.jpg'
                                                    }
                                                    alt="Soft & Silky Shampoo"
                                                    className="w-full h-full object-contain"
                                                />
                                            </div>
                                            <div>
                                                <h4 className="text-sm font-semibold text-gray-900">Soft &amp; Silky Shampoo</h4>
                                                <p className="text-xs text-gray-600 mt-0.5">₹ 399</p>
                                            </div>
                                        </div>
                                    </div>
                                    <div className="mt-6">
                                        <button
                                            type="button"
                                            onClick={async () => {
                                                const litter = products.find((p) => p.slug === 'clumping-cat-litter');
                                                const shampoo = products.find((p) => p.slug === 'soft-silky-dog-shampoo');
                                                if (litter) await addToCart(litter);
                                                if (shampoo) await addToCart(shampoo);
                                                setBundleAdded(true);
                                                setTimeout(() => setBundleAdded(false), 1800);
                                            }}
                                            className="w-full bg-black hover:bg-gray-800 text-white font-semibold py-3 px-5 rounded-full text-sm transition-colors shadow-xs"
                                        >
                                            {bundleAdded ? 'Both Added to Cart ✓' : 'Add both · Save 10%'}
                                        </button>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </section>

                    {showClumpModal && (
                        <div
                            className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
                            onClick={() => setShowClumpModal(false)}
                        >
                            <div
                                className="bg-white rounded-3xl max-w-md w-full p-8 text-center shadow-2xl"
                                onClick={(e) => e.stopPropagation()}
                            >
                                <div className="w-14 h-14 rounded-full bg-emerald-100 text-emerald-900 flex items-center justify-center mx-auto mb-4">
                                    <span className="material-symbols-outlined text-[28px]">science</span>
                                </div>
                                <h3 className="font-serif text-2xl text-emerald-950 mb-2">15-Second Clump Test</h3>
                                <p className="text-sm text-gray-600 leading-relaxed mb-6">
                                    Our high-purity sodium bentonite absorbs moisture in under 15 seconds, forming a
                                    rock-solid, non-crumbling clump that lifts cleanly without leaving damp residue
                                    behind.
                                </p>
                                <button
                                    type="button"
                                    onClick={() => setShowClumpModal(false)}
                                    className="px-6 py-2.5 rounded-full bg-black text-white text-sm font-semibold"
                                >
                                    Close
                                </button>
                            </div>
                        </div>
                    )}
                </>
            )}
        </div>
    );
};
