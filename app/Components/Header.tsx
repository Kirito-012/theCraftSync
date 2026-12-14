'use client'
import {useState, useRef, useEffect} from 'react'
import Image from 'next/image'
import logo from '../assets/logo.png'
import Link from 'next/link'
import gsap from 'gsap'
import { useLoading } from '../lib/LoadingContext'
import { usePathname } from 'next/navigation'

export default function Navbar() {
	const { isLoading } = useLoading()
	const [isMenuOpen, setIsMenuOpen] = useState(false)
	const [isVisible, setIsVisible] = useState(true)
	const navRef = useRef<HTMLDivElement>(null)
	const menuRef = useRef<HTMLDivElement>(null)
	const pathname = usePathname()

	const navItems: {name: string; href: string; hasDropdown?: boolean; highlight?: boolean}[] = [
		{name: 'Home', href: '/'},
		{name: 'Projects', href: '/projects'},
		{name: 'About Us', href: '/about-us'},
		{name: 'Blog', href: '/blogs'},
		{name: 'Join Kumbh', href: '/kumbh', highlight: true},
	]

	useEffect(() => {
		let lastY = window.pageYOffset
		const handleScroll = () => {
			const currentY = window.pageYOffset
			// Add a small threshold to avoid jitters
			if (Math.abs(currentY - lastY) < 5) return

			if (currentY > lastY && currentY > 100 && !isMenuOpen) {
				// Scrolling down and past 100px
				setIsVisible(false)
			} else if (currentY < lastY || isMenuOpen) {
				// Scrolling up or menu is open
				setIsVisible(true)
			}

			lastY = currentY
		}

		window.addEventListener('scroll', handleScroll, {passive: true})

		return () => {
			window.removeEventListener('scroll', handleScroll)
		}
	}, [isMenuOpen])

	useEffect(() => {
		if (isMenuOpen && menuRef.current) {
			const items = menuRef.current.children
			const anim = gsap.fromTo(
				items,
				{y: 50, opacity: 0},
				{y: 0, opacity: 1, duration: 0.5, stagger: 0.1, ease: 'power3.out'}
			)
			
			return () => {
				if (anim) anim.kill()
			}
		}
	}, [isMenuOpen])

	// Entrance animation
	useEffect(() => {
		if (!isLoading) {
			const ctx = gsap.context(() => {
				gsap.fromTo(navRef.current,
					{ 
						y: -100, 
						opacity: 0,
					},
					{ 
						y: 0, 
						opacity: 1, 
						duration: 1.2, 
						ease: 'power4.out', 
						delay: 0.5,
						onComplete: () => {
							// Optional: Signal that entrance is done if needed
						}
					}
				);
			}, navRef);
			return () => ctx.revert();
		}
	}, [isLoading]);

	// Scroll-to-hide animation
	useEffect(() => {
		if (!isLoading && navRef.current) {
			const ctx = gsap.context(() => {
				gsap.to(navRef.current, {
					y: isVisible ? 0 : -150,
					duration: 0.6,
					ease: 'power3.out',
					overwrite: 'auto'
				});
			}, navRef);
			return () => ctx.revert();
		}
	}, [isVisible, isLoading]);

	return (
		<header>
		<nav
			aria-label='Primary'
			ref={navRef}
			className="fixed top-3 left-0 right-0 mx-auto z-9999 w-[95%] md:w-[80%] max-w-4xl"
			style={{ opacity: 0, transform: 'translateY(-100px)' }} // Initial state to prevent FOUC
		>
			<div
				className={`bg-black/90 px-4 sm:px-6 backdrop-blur-xl shadow-2xl border border-white/10 transition-all duration-500 ease-[cubic-bezier(0.87,0,0.13,1)] overflow-hidden flex flex-col ${
					isMenuOpen
						? 'rounded-4xl pt-6 pb-12 h-[85vh]'
						: 'rounded-[34px] md:px-8 py-3 h-17'
				}`}>
				<div
					className={`flex items-center justify-between w-full gap-4 sm:gap-20 transition-all duration-300`}>
					{/* Logo */}
					<Link href='/' aria-label='TheCraftSync home'>
						<Image
							src={logo}
							alt='TheCraftSync'
							width={40}
							height={40}
							className='h-6 sm:h-8 w-auto shrink-0'
						/>
					</Link>

					{/* Desktop Navigation */}
					<ul className='hidden lg:flex items-center gap-5'>
						{navItems.map((item, index) => (
							<li key={index}>
							<Link
								href={item.href}
								className={`transition-colors duration-300 text-sm font-medium flex items-center gap-1 group whitespace-nowrap ${
									pathname === item.href
										? 'text-white'
										: 'text-zinc-400 hover:text-white'
								}`}>
								{item.highlight && <span aria-hidden='true' className='h-1.5 w-1.5 rounded-full bg-orange-500 animate-pulse' />}
								{item.name}
								{item.hasDropdown && (
									<svg
										className='w-4 h-4 group-hover:rotate-180 transition-transform duration-300'
										fill='none'
										stroke='currentColor'
										viewBox='0 0 24 24'>
										<path
											strokeLinecap='round'
											strokeLinejoin='round'
											strokeWidth={2}
											d='M19 9l-7 7-7-7'
										/>
									</svg>
								)}
							</Link>
							</li>
						))}
					</ul>

					{/* Contact Button - Desktop */}
					<div>
						<Link
							href='/contact'
							className='hidden lg:flex cursor-pointer items-center gap-2 border-2 border-gray-800 text-white px-6 py-2.5 rounded-full font-medium text-sm transition-all duration-300 hover:bg-white hover:text-black group'>
							Contact Us
						</Link>
					</div>

					{/* Mobile Menu Button */}
					<button
						onClick={() => setIsMenuOpen(!isMenuOpen)}
						className='lg:hidden text-white p-2 relative z-50'
						aria-label='Toggle menu'>
						<div className='flex flex-col gap-1.5 w-6'>
							<span
								className={`h-0.5 w-full bg-white transition-all duration-300 ${
									isMenuOpen ? 'rotate-45 translate-y-2' : ''
								}`}
							/>
							<span
								className={`h-0.5 w-full bg-white transition-all duration-300 ${
									isMenuOpen ? 'opacity-0' : ''
								}`}
							/>
							<span
								className={`h-0.5 w-full bg-white transition-all duration-300 ${
									isMenuOpen ? '-rotate-45 -translate-y-2' : ''
								}`}
							/>
						</div>
					</button>
				</div>

				{/* Mobile Menu Content */}
				{isMenuOpen && (
					<div
						ref={menuRef}
						className='lg:hidden mt-12 flex flex-col justify-between flex-1 h-full w-full'>
						<ul className='flex flex-col gap-6 text-center'>
							{navItems.map((item, index) => (
								<li key={index}>
								<Link
									href={item.href}
									className={`text-3xl font-heading font-bold transition-colors ${
										pathname === item.href
											? 'text-white'
											: 'text-zinc-500 hover:text-white'
									}`}
									onClick={() => setIsMenuOpen(false)}>
									{item.name}
									{item.highlight && <span aria-hidden='true' className='ml-3 inline-block h-2 w-2 rounded-full bg-orange-500 align-middle' />}
								</Link>
								</li>
							))}
						</ul>

						{/* Contact Button - Mobile */}
						<div className='flex flex-col gap-4 w-full'>
							<Link
								href='/contact'
								onClick={() => setIsMenuOpen(false)}
								className='w-full bg-white text-black py-4 rounded-full font-bold text-center tracking-wider hover:bg-gray-200 transition-colors'>
								CONTACT US
							</Link>
						</div>
					</div>
				)}
			</div>
		</nav>
		</header>
	)
}
