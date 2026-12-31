package main

import (
	"os"

	"github.com/gin-gonic/gin"
)

func main() {
	r := gin.Default()
	r.GET("/health", func(c *gin.Context) { c.JSON(200, gin.H{"ok": true}) })
	r.POST("/orders", createOrder)
	r.Run(":" + os.Getenv("PORT"))
}

func createOrder(c *gin.Context) { c.JSON(201, gin.H{"api": os.Getenv("ORDERS_URL")}) }
