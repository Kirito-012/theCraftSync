import React from 'react'
import connectDB from '../../config/database'
import Blog from '../../models/Blog'
import '../../models/Category'
import BlogContent from './BlogContent'
import { notFound } from 'next/navigation'
import { Metadata } from 'next'
import { sanitizeBlogHtml } from '../../lib/sanitizeHtml'

interface PageProps {
  params: Promise<{ id: string }>
}

async function getPostData(idOrSlug: string) {
  await connectDB()
  
  // Try finding by slug first, then by ID
  let post = await Blog.findOne({ slug: idOrSlug }).populate('category').lean()
  if (!post && idOrSlug.match(/^[0-9a-fA-F]{24}$/)) {
    post = await Blog.findById(idOrSlug).populate('category').lean()
  }
  
  if (!post) return null

  // Fetch recent posts
  const recentPostsData = await Blog.find({ _id: { $ne: post._id } })
    .populate('category')
    .sort({ createdAt: -1 })
    .limit(3)
    .lean()

  return {
    post: { ...JSON.parse(JSON.stringify(post)), content: sanitizeBlogHtml(post.content) },
    recentPosts: JSON.parse(JSON.stringify(recentPostsData))
  }
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params
  const data = await getPostData(id)
  
  if (!data) return { title: 'Post Not Found', robots: { index: false, follow: false } }

  const url = `https://www.thecraftsync.com/blogs/${data.post.slug || data.post._id}`

  return {
    title: { absolute: data.post.metaTitle || `${data.post.title} | TheCraftSync` },
    description: data.post.metaDescription,
    authors: data.post.author ? [{ name: data.post.author }] : undefined,
    alternates: { canonical: url },
    openGraph: {
      title: data.post.title,
      description: data.post.metaDescription,
      url,
      siteName: 'TheCraftSync',
      images: [data.post.image],
      type: 'article',
      publishedTime: data.post.date,
      modifiedTime: data.post.updatedAt || data.post.date,
      authors: data.post.author ? [data.post.author] : undefined,
    },
    twitter: {
      card: 'summary_large_image',
      title: data.post.title,
      description: data.post.metaDescription,
      images: [data.post.image],
    }
  }
}

export default async function BlogPostPage({ params }: PageProps) {
  const { id } = await params
  const data = await getPostData(id)

  if (!data) {
    notFound()
  }

  const url = `https://www.thecraftsync.com/blogs/${data.post.slug || data.post._id}`
  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'BlogPosting',
        '@id': `${url}#article`,
        mainEntityOfPage: url,
        headline: data.post.title,
        description: data.post.metaDescription,
        image: data.post.image,
        datePublished: data.post.date,
        dateModified: data.post.updatedAt || data.post.date,
        author: { '@type': 'Person', name: data.post.author || 'TheCraftSync' },
        publisher: { '@id': 'https://www.thecraftsync.com/#organization' },
        articleSection: data.post.category?.name,
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://www.thecraftsync.com' },
          { '@type': 'ListItem', position: 2, name: 'Blog', item: 'https://www.thecraftsync.com/blogs' },
          { '@type': 'ListItem', position: 3, name: data.post.title, item: url },
        ],
      },
    ],
  }

  return (
    <>
      <script
        type='application/ld+json'
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }}
      />
      <BlogContent post={data.post} recentPosts={data.recentPosts} />
    </>
  )
}
